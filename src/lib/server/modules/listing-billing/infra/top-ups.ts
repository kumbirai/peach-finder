import { and, eq } from 'drizzle-orm';
import type { Database } from '../../../db';
import { writeAudit } from '../../../shared/audit';
import { newId, type InvoiceId, type ProviderProfileId, type UserId } from '../../../shared/ids';
import { bucketSpec, consumeRateLimit } from '../../../shared/rate-limit';
import { isUniqueConstraintViolation } from '../../../shared/unique-constraint';
import { Err, Ok, type Result, type UseCaseError } from '../../../shared/result';
import { getConfig } from '../../platform-configuration';
import type { PaymentAdapters, VoucherIssuer } from '../app/ports';
import { addDaysUtc } from '../domain/subscription-state';
import type { InvoiceLineItem } from '../domain/invoice';
import { isPayableState, type PaymentRail, type VoucherIssuerId } from '../domain/payment-rails';
import type { PaymentProgress, TopUpStep } from '../domain/payment-outcomes';
import { matchesPinLength, normalizeVoucherPin, voucherPinLast4 } from '../domain/voucher-pin';
import { chargeSavedCard, openInvoiceAfterCredit } from './card-charges';
import { progressFromRecord, progressFromSettlement } from './payment-progress';
import {
	clearInvoiceAttempt,
	ensureEftReference,
	lockInvoice,
	recordInvoiceAttempt,
	type InvoiceRecord
} from './invoice-write';
import { getListingBillingRow } from './listing-billing-write';
import {
	invoiceIdFromPspReference,
	pspReferenceForInvoice,
	settlePspTransaction,
	type PspSource
} from './psp-settlement';
import { railAvailability } from './rails-availability';
import { recordPayment } from './record-payment';
import { invoices, voucherRedemptions } from './schema';

type Payer = {
	providerProfileId: ProviderProfileId;
	ownerId: UserId;
	email: string;
};

const RAIL_DISABLED: UseCaseError = { kind: 'precondition_failed', reason: 'RAIL_DISABLED' };

function dueCents(invoice: InvoiceRecord): number {
	return invoice.amountCents - invoice.amountPaidCents;
}

/**
 * Starts a one-month payment for a line item on the chosen rail (FR-MONET-10). Account credit is
 * spent first; whatever is still due goes to the rail. The step returned tells the client what to
 * do next: nothing (settled), follow a hosted checkout, show EFT instructions, or ask for a PIN.
 */
export async function startTopUp(
	db: Database,
	adapters: PaymentAdapters,
	input: Payer & {
		lineItem: InvoiceLineItem;
		rail: PaymentRail;
		appOrigin: string;
		now: Date;
		correlationId: string;
	}
): Promise<Result<TopUpStep, UseCaseError>> {
	const availability = railAvailability(adapters);
	if (!availability.rails.includes(input.rail)) return Err(RAIL_DISABLED);

	const listing = await getListingBillingRow(db, input.providerProfileId);
	if (!listing) return Err({ kind: 'not_found', resource: 'listing' });
	if (!isPayableState(input.lineItem, listing.state)) {
		return Err({
			kind: 'precondition_failed',
			reason:
				input.lineItem === 'featuring'
					? 'Featuring requires an active listing.'
					: 'Listing payment is not due for your current billing state.'
		});
	}

	if (input.rail === 'card') {
		if (!adapters.paystack) return Err(RAIL_DISABLED);
		const charged = await chargeSavedCard(db, adapters.paystack, input);
		return charged.ok ? Ok({ kind: 'settled', progress: charged.value }) : charged;
	}

	const { invoice, settled } = await openInvoiceAfterCredit(db, input);
	if (settled) return Ok({ kind: 'settled', progress: settled });
	const invoiceId = invoice.id as InvoiceId;

	switch (input.rail) {
		case 'paystack_eft':
		case 'open_banking':
			return startHostedCheckout(db, adapters, {
				...input,
				rail: input.rail,
				invoice,
				listingState: listing.state
			});
		case 'manual_eft': {
			const bankDetails = availability.bankDetails;
			if (!bankDetails) return Err(RAIL_DISABLED);
			const issued = await ensureEftReference(db, invoiceId, input.now);
			return Ok({
				kind: 'eft_instructions',
				invoiceId,
				reference: issued.reference,
				amountDueCents: dueCents(invoice),
				bankDetails,
				payBy: addDaysUtc(
					issued.issuedAt,
					getConfig('listing-billing.eft_reference_validity_days')
				).toISOString()
			});
		}
		case 'voucher':
			return Ok({
				kind: 'voucher_form',
				invoiceId,
				amountDueCents: dueCents(invoice),
				issuers: availability.voucherIssuers
			});
	}
}

async function startHostedCheckout(
	db: Database,
	adapters: PaymentAdapters,
	input: Payer & {
		rail: 'paystack_eft' | 'open_banking';
		invoice: InvoiceRecord;
		listingState: string;
		appOrigin: string;
		now: Date;
	}
): Promise<Result<TopUpStep, UseCaseError>> {
	const provider = input.rail === 'paystack_eft' ? adapters.paystack : adapters.openBanking;
	if (!provider) return Err(RAIL_DISABLED);
	const invoiceId = input.invoice.id as InvoiceId;
	const reference = pspReferenceForInvoice(invoiceId);
	const psp: PspSource = input.rail === 'paystack_eft' ? 'paystack' : 'open_banking';
	await db.transaction((tx) =>
		recordInvoiceAttempt(tx, invoiceId, {
			rail: input.rail,
			pspInvoiceRef: reference,
			now: input.now
		})
	);
	const callback = new URL('/provider/billing/top-up/complete', input.appOrigin);
	callback.searchParams.set('psp', psp);
	callback.searchParams.set('reference', reference);
	// The webhook can land before the payer returns, so the return page cannot read "was it hidden?"
	// from the listing any more; it only changes the wording of the notice.
	callback.searchParams.set('from', input.listingState);
	const session = await provider.initializeHostedPayment({
		email: input.email,
		amountCents: dueCents(input.invoice),
		reference,
		callbackUrl: callback.toString(),
		metadata: {
			providerProfileId: input.providerProfileId,
			ownerId: input.ownerId,
			invoiceId
		}
	});
	if (!session.ok) {
		await db.transaction((tx) => clearInvoiceAttempt(tx, invoiceId));
		return session;
	}
	return Ok({ kind: 'redirect', url: session.value.redirectUrl });
}

/**
 * The payer is back from a hosted checkout. We ask the PSP for the outcome rather than trusting
 * the redirect (the webhook may not have arrived yet); settling is idempotent with the webhook.
 */
export async function completeHostedTopUp(
	db: Database,
	adapters: PaymentAdapters,
	input: {
		providerProfileId: ProviderProfileId;
		psp: PspSource;
		reference: string;
		now: Date;
		correlationId: string;
	}
): Promise<Result<PaymentProgress, UseCaseError>> {
	const invoiceId = invoiceIdFromPspReference(input.reference);
	if (!invoiceId) return Err({ kind: 'not_found', resource: 'payment' });
	const owned = await db
		.select({ id: invoices.id })
		.from(invoices)
		.where(and(eq(invoices.id, invoiceId), eq(invoices.providerProfileId, input.providerProfileId)))
		.limit(1);
	if (owned.length === 0) return Err({ kind: 'not_found', resource: 'payment' });

	const provider = input.psp === 'paystack' ? adapters.paystack : adapters.openBanking;
	if (!provider) return Err(RAIL_DISABLED);
	const status = await provider.verifyTransaction(input.reference);
	if (!status.ok) return status;
	const settlement = await settlePspTransaction(db, {
		source: input.psp,
		transaction: status.value,
		now: input.now,
		correlationId: input.correlationId
	});
	return Ok(progressFromSettlement(invoiceId as InvoiceId, settlement));
}

/**
 * Redeems a voucher PIN against an open invoice (billing LLD §13.5). The PIN is passed to the
 * issuer and dropped: never logged, stored or echoed. A redemption row is written *before* the
 * issuer call, so an unknown outcome (timeout) is resolved with the issuer before any retry and a
 * voucher can never be redeemed twice.
 */
export async function redeemVoucher(
	db: Database,
	adapters: PaymentAdapters,
	input: {
		providerProfileId: ProviderProfileId;
		ownerId: UserId;
		invoiceId: string;
		issuer: VoucherIssuerId;
		pin: string;
		clientIp: string;
		now: Date;
		correlationId: string;
	}
): Promise<Result<PaymentProgress, UseCaseError>> {
	const availability = railAvailability(adapters);
	const issuer = adapters.voucherIssuers.get(input.issuer);
	if (!availability.voucherIssuers.includes(input.issuer) || !issuer) return Err(RAIL_DISABLED);

	const pin = normalizeVoucherPin(input.pin);
	if (!pin || !matchesPinLength(pin, issuer.pinLengths)) {
		return Err({
			kind: 'validation_failed',
			issues: [
				{
					path: 'pin',
					message: `Enter the ${issuer.pinLengths.join(' or ')}-digit PIN printed on the voucher.`
				}
			]
		});
	}

	const invoice = await db
		.select()
		.from(invoices)
		.where(
			and(eq(invoices.id, input.invoiceId), eq(invoices.providerProfileId, input.providerProfileId))
		)
		.limit(1)
		.then((rows) => rows[0] ?? null);
	if (!invoice) return Err({ kind: 'not_found', resource: 'invoice' });

	const limited = await consumeVoucherRateLimits(db, input);
	if (!limited.ok) return limited;

	const resolved = await resolveUnknownRedemptions(db, adapters, invoice.id as InvoiceId, input);
	if (!resolved.ok) return resolved;
	let claimed:
		| { kind: 'paid' }
		| { kind: 'closed' }
		| { kind: 'in_flight' }
		| {
				kind: 'claimed';
				current: NonNullable<Awaited<ReturnType<typeof lockInvoice>>>;
				redemptionId: string;
				merchantRef: string;
		  };
	try {
		claimed = await db.transaction(async (tx) => {
			const current = await lockInvoice(tx, invoice.id);
			if (current?.status === 'paid') {
				return { kind: 'paid' as const };
			}
			if (current?.status !== 'pending') {
				return { kind: 'closed' as const };
			}
			const unknown = await tx
				.select({ id: voucherRedemptions.id })
				.from(voucherRedemptions)
				.where(
					and(
						eq(voucherRedemptions.invoiceId, invoice.id),
						eq(voucherRedemptions.status, 'unknown')
					)
				)
				.limit(1);
			if (unknown.length > 0) return { kind: 'in_flight' as const };
			const redemptionId = newId();
			const merchantRef = `pfv-${redemptionId}`;
			await tx.insert(voucherRedemptions).values({
				id: redemptionId,
				invoiceId: invoice.id,
				issuer: input.issuer,
				merchantRef,
				pinLast4: voucherPinLast4(pin),
				status: 'unknown',
				createdAt: input.now
			});
			return { kind: 'claimed' as const, current, redemptionId, merchantRef };
		});
	} catch (error) {
		if (isUniqueConstraintViolation(error)) {
			return Err({
				kind: 'conflict',
				reason: 'A voucher redemption for this payment is already being checked.'
			});
		}
		throw error;
	}
	if (claimed.kind === 'paid') {
		return Ok({ outcome: 'paid', invoiceId: invoice.id as InvoiceId });
	}
	if (claimed.kind === 'closed') {
		return Err({
			kind: 'precondition_failed',
			reason: 'This payment has closed. Start a new payment from your billing page.'
		});
	}
	if (claimed.kind === 'in_flight') {
		return Err({
			kind: 'conflict',
			reason: 'A voucher redemption for this payment is already being checked.'
		});
	}

	const { current, redemptionId, merchantRef } = claimed;

	const redemption = await issuer.redeem({ pin, amountCents: dueCents(current), merchantRef });
	if (!redemption.ok) {
		return redemption.error.kind === 'unavailable'
			? Err({ kind: 'unavailable', dependency: 'voucher_issuer' })
			: redemption;
	}
	if (redemption.value.status === 'rejected') {
		await db
			.update(voucherRedemptions)
			.set({ status: 'rejected', resolvedAt: input.now })
			.where(eq(voucherRedemptions.id, redemptionId));
		return Err({ kind: 'precondition_failed', reason: 'VOUCHER_REJECTED' });
	}
	return settleRedemption(db, {
		redemptionId,
		invoiceId: invoice.id as InvoiceId,
		issuer: input.issuer,
		pinLast4: voucherPinLast4(pin),
		issuerTxnRef: redemption.value.issuerTxnRef,
		redeemedCents: redemption.value.redeemedCents,
		ownerId: input.ownerId,
		now: input.now,
		correlationId: input.correlationId
	});
}

async function consumeVoucherRateLimits(
	db: Database,
	input: { ownerId: UserId; clientIp: string; now: Date }
): Promise<Result<void, UseCaseError>> {
	const perAccount = await consumeRateLimit(
		db,
		bucketSpec(
			'voucher_redeem',
			60 * 60_000,
			getConfig('listing-billing.voucher_max_attempts_per_hour')
		),
		`account:${input.ownerId}`,
		input.now
	);
	const perIp = perAccount.ok
		? await consumeRateLimit(db, bucketSpec('voucher_redeem'), `ip:${input.clientIp}`, input.now)
		: perAccount;
	if (perIp.ok) return perIp;
	return perIp.error.kind === 'rate_limited'
		? Err({ ...perIp.error, reason: 'VOUCHER_ATTEMPTS_EXCEEDED' })
		: perIp;
}

/**
 * Settles earlier redemptions on this invoice whose result we never received. Until every one is
 * resolved, no new PIN is sent — the unknown one may have taken the money.
 */
async function resolveUnknownRedemptions(
	db: Database,
	adapters: PaymentAdapters,
	invoiceId: InvoiceId,
	input: { ownerId: UserId; now: Date; correlationId: string }
): Promise<Result<void, UseCaseError>> {
	const unknown = await db
		.select()
		.from(voucherRedemptions)
		.where(
			and(eq(voucherRedemptions.invoiceId, invoiceId), eq(voucherRedemptions.status, 'unknown'))
		);
	for (const row of unknown) {
		const issuer: VoucherIssuer | undefined = adapters.voucherIssuers.get(
			row.issuer as VoucherIssuerId
		);
		if (!issuer) return Err({ kind: 'unavailable', dependency: 'voucher_issuer' });
		const lookup = await issuer.lookup(row.merchantRef);
		if (!lookup.ok) return Err({ kind: 'unavailable', dependency: 'voucher_issuer' });
		if (lookup.value.status === 'not_redeemed') {
			await db
				.update(voucherRedemptions)
				.set({ status: 'rejected', resolvedAt: input.now })
				.where(eq(voucherRedemptions.id, row.id));
			continue;
		}
		await settleRedemption(db, {
			redemptionId: row.id,
			invoiceId,
			issuer: row.issuer as VoucherIssuerId,
			pinLast4: row.pinLast4,
			issuerTxnRef: lookup.value.issuerTxnRef,
			redeemedCents: lookup.value.redeemedCents,
			ownerId: input.ownerId,
			now: input.now,
			correlationId: input.correlationId
		});
	}
	return Ok(undefined);
}

async function settleRedemption(
	db: Database,
	input: {
		redemptionId: string;
		invoiceId: InvoiceId;
		issuer: VoucherIssuerId;
		pinLast4: string;
		issuerTxnRef: string;
		redeemedCents: number;
		ownerId: UserId;
		now: Date;
		correlationId: string;
	}
): Promise<Result<PaymentProgress, UseCaseError>> {
	return db.transaction(async (tx) => {
		await tx
			.update(voucherRedemptions)
			.set({
				status: 'redeemed',
				issuerTxnRef: input.issuerTxnRef,
				redeemedCents: input.redeemedCents,
				resolvedAt: input.now
			})
			.where(eq(voucherRedemptions.id, input.redemptionId));
		const outcome = await recordPayment(tx, {
			invoiceId: input.invoiceId,
			source: 'voucher',
			externalId: `${input.issuer}:${input.issuerTxnRef}`,
			rail: 'voucher',
			amountCents: input.redeemedCents,
			externalRef: input.issuerTxnRef,
			now: input.now,
			correlationId: input.correlationId
		});
		await writeAudit(tx, {
			actorId: input.ownerId,
			actorRole: 'provider',
			action: 'listing-billing.voucher_redeemed',
			targetType: 'invoice',
			targetId: input.invoiceId,
			metadata: {
				issuer: input.issuer,
				pinLast4: input.pinLast4,
				issuerTxnRef: input.issuerTxnRef,
				redeemedCents: input.redeemedCents
			},
			correlationId: input.correlationId
		});
		return Ok(progressFromRecord(input.invoiceId, outcome));
	});
}
