import { eq } from 'drizzle-orm';
import type { Transaction } from '../../../db';
import { writeAudit } from '../../../shared/audit';
import type { InvoiceId, ProviderProfileId, UserId } from '../../../shared/ids';
import { publish } from '../../../shared/outbox';
import { getConfig } from '../../platform-configuration';
import type { InvoiceLineItem } from '../domain/invoice';
import { allocatePayment } from '../domain/payment-allocation';
import type { PaymentEventSource, SettlementRail } from '../domain/payment-rails';
import { applyListingChargeFailure, applyListingPayment, lockListing } from './billing-transitions';
import { paymentFailedEvent, paymentSucceededEvent } from './billing-events';
import { appendCreditEntry, getCreditBalance } from './credit-ledger';
import { applyFeaturingPayment, forceLapseFeaturing } from './featuring-transitions';
import {
	getOrCreateOpenInvoice,
	findOpenInvoice,
	lockInvoice,
	markInvoiceFailed,
	type InvoiceRecord
} from './invoice-write';
import { getListingBillingRow } from './listing-billing-write';
import { claimPaymentEvent } from './payment-ledger';
import { invoices } from './schema';

export type PaymentActor = { id: UserId; role: 'admin' } | { id: null; role: 'system' };

export type RecordPaymentInput = {
	invoiceId: string;
	source: PaymentEventSource;
	/** Identifies the external fact (PSP reference, issuer transaction, statement line). */
	externalId: string;
	rail: SettlementRail;
	amountCents: number;
	/** Shown on the receipt: PSP reference, issuer transaction ref, statement line. */
	externalRef: string | null;
	now: Date;
	correlationId: string;
	actor?: PaymentActor;
};

export type RecordPaymentOutcome =
	/** Already processed. `invoiceStatus` is where the bill stands now, so callers report it truthfully. */
	| { status: 'duplicate'; invoiceId: InvoiceId; invoiceStatus: string }
	| { status: 'invoice_not_found' }
	| { status: 'partial'; invoiceId: InvoiceId; remainingDueCents: number }
	| { status: 'paid'; invoiceId: InvoiceId; overflowCents: number }
	| { status: 'credited'; invoiceId: InvoiceId; creditedCents: number };

const SYSTEM: PaymentActor = { id: null, role: 'system' };

/**
 * The one landing function for money on every rail (billing LLD §13.2). Inside one transaction it
 * claims the external fact, applies it to the invoice, turns any excess into account credit, and
 * runs the listing/featuring transition — so no rail has its own path to `paid_listed`. Money that
 * arrives for an invoice that can no longer take it (paid, expired, refunded) is never dropped: it
 * becomes credit and settles anything overdue.
 */
export async function recordPayment(
	tx: Transaction,
	input: RecordPaymentInput
): Promise<RecordPaymentOutcome> {
	if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
		throw new Error('Payments are positive integer cents');
	}
	const invoice = await lockInvoice(tx, input.invoiceId);
	if (!invoice) return { status: 'invoice_not_found' };
	if (!(await claimPaymentEvent(tx, input.source, input.externalId, input.now))) {
		return {
			status: 'duplicate',
			invoiceId: invoice.id as InvoiceId,
			invoiceStatus: invoice.status
		};
	}
	const providerProfileId = invoice.providerProfileId as ProviderProfileId;
	const actor = input.actor ?? SYSTEM;

	if (invoice.status !== 'pending') {
		await creditUnappliedPayment(tx, {
			invoice,
			amountCents: input.amountCents,
			sourceRef: `${input.source}:${input.externalId}`,
			note: `invoice_${invoice.status}`,
			actor,
			now: input.now,
			correlationId: input.correlationId
		});
		return {
			status: 'credited',
			invoiceId: invoice.id as InvoiceId,
			creditedCents: input.amountCents
		};
	}

	const allocation = allocatePayment({
		invoiceAmountCents: invoice.amountCents,
		alreadyPaidCents: invoice.amountPaidCents,
		incomingCents: input.amountCents
	});
	const amountPaidCents = invoice.amountPaidCents + allocation.appliedCents;

	if (allocation.overflowCents > 0) {
		await appendCreditEntry(tx, {
			providerProfileId,
			amountCents: allocation.overflowCents,
			reason: 'overpayment',
			sourceRef: `${input.source}:${input.externalId}`,
			now: input.now,
			correlationId: input.correlationId
		});
	}

	if (!allocation.settlesInvoice) {
		await tx.update(invoices).set({ amountPaidCents }).where(eq(invoices.id, invoice.id));
		await writeAudit(tx, {
			actorId: actor.id,
			actorRole: actor.role,
			action: 'listing-billing.partial_payment',
			targetType: 'invoice',
			targetId: invoice.id,
			metadata: {
				rail: input.rail,
				receivedCents: input.amountCents,
				remainingDueCents: allocation.remainingDueCents
			},
			correlationId: input.correlationId
		});
		return {
			status: 'partial',
			invoiceId: invoice.id as InvoiceId,
			remainingDueCents: allocation.remainingDueCents
		};
	}

	await tx
		.update(invoices)
		.set({
			status: 'paid',
			rail: input.rail,
			amountPaidCents,
			pspInvoiceRef: input.externalRef ?? invoice.pspInvoiceRef,
			paidAt: input.now
		})
		.where(eq(invoices.id, invoice.id));

	const applied = await applyPaidInvoice(tx, {
		invoice,
		rail: input.rail,
		now: input.now,
		correlationId: input.correlationId
	});
	if (!applied) {
		await tx.update(invoices).set({ status: 'void' }).where(eq(invoices.id, invoice.id));
		await creditUnappliedPayment(tx, {
			invoice,
			amountCents: amountPaidCents,
			sourceRef: `invoice:${invoice.id}`,
			note: 'line_item_not_applicable',
			actor,
			now: input.now,
			correlationId: input.correlationId
		});
		return {
			status: 'credited',
			invoiceId: invoice.id as InvoiceId,
			creditedCents: amountPaidCents
		};
	}

	await publish(
		tx,
		paymentSucceededEvent(
			{
				providerProfileId,
				invoiceId: invoice.id as InvoiceId,
				amountCents: invoice.amountCents,
				rail: input.rail,
				lineItem: invoice.lineItem as InvoiceLineItem
			},
			input.correlationId,
			input.now
		)
	);
	return {
		status: 'paid',
		invoiceId: invoice.id as InvoiceId,
		overflowCents: allocation.overflowCents
	};
}

async function applyPaidInvoice(
	tx: Transaction,
	input: { invoice: InvoiceRecord; rail: SettlementRail; now: Date; correlationId: string }
): Promise<boolean> {
	const transition = {
		providerProfileId: input.invoice.providerProfileId as ProviderProfileId,
		invoiceId: input.invoice.id as InvoiceId,
		rail: input.rail,
		now: input.now,
		correlationId: input.correlationId
	};
	const result =
		input.invoice.lineItem === 'featuring'
			? await applyFeaturingPayment(tx, transition)
			: await applyListingPayment(tx, transition);
	return result.applied;
}

async function creditUnappliedPayment(
	tx: Transaction,
	input: {
		invoice: InvoiceRecord;
		amountCents: number;
		sourceRef: string;
		note: string;
		actor: PaymentActor;
		now: Date;
		correlationId: string;
	}
): Promise<void> {
	if (input.amountCents === 0) return;
	const providerProfileId = input.invoice.providerProfileId as ProviderProfileId;
	await appendCreditEntry(tx, {
		providerProfileId,
		amountCents: input.amountCents,
		reason: 'unapplied_payment',
		sourceRef: input.sourceRef,
		now: input.now,
		correlationId: input.correlationId
	});
	await writeAudit(tx, {
		actorId: input.actor.id,
		actorRole: input.actor.role,
		action: 'listing-billing.payment_credited',
		targetType: 'invoice',
		targetId: input.invoice.id,
		metadata: { amountCents: input.amountCents, reason: input.note },
		correlationId: input.correlationId
	});
	await settleOverdueListingFromCredit(tx, {
		providerProfileId,
		now: input.now,
		correlationId: input.correlationId
	});
}

/**
 * Pays an open invoice from account credit, in full or in part. Holds the invoice and listing locks
 * (in that order, like every payment path) so two concurrent spends cannot overdraw the balance.
 * Returns the outcome, or null when there is no credit to use.
 */
export async function payInvoiceFromCredit(
	tx: Transaction,
	input: { invoice: InvoiceRecord; now: Date; correlationId: string }
): Promise<RecordPaymentOutcome | null> {
	const providerProfileId = input.invoice.providerProfileId as ProviderProfileId;
	const invoice = (await lockInvoice(tx, input.invoice.id)) ?? input.invoice;
	await lockListing(tx, providerProfileId);
	const due = invoice.amountCents - invoice.amountPaidCents;
	const balance = await getCreditBalance(tx, providerProfileId);
	const spend = Math.min(balance, due);
	if (spend <= 0) return null;

	const spendRef = `${invoice.id}:${invoice.amountPaidCents}`;
	await appendCreditEntry(tx, {
		providerProfileId,
		amountCents: -spend,
		reason: 'applied_to_invoice',
		sourceRef: spendRef,
		now: input.now,
		correlationId: input.correlationId
	});
	return recordPayment(tx, {
		invoiceId: invoice.id,
		source: 'credit',
		externalId: spendRef,
		rail: 'credit',
		amountCents: spend,
		externalRef: null,
		now: input.now,
		correlationId: input.correlationId
	});
}

/**
 * A listing in grace or unpublished whose credit now covers a month is paid up at once — a late
 * EFT or a voucher overflow republishes without waiting for the daily job.
 */
export async function settleOverdueListingFromCredit(
	tx: Transaction,
	input: { providerProfileId: ProviderProfileId; now: Date; correlationId: string }
): Promise<boolean> {
	// Read without the listing lock: invoice-then-listing is the lock order on every payment path,
	// and applyListingPayment re-checks the state under its own lock.
	const listing = await getListingBillingRow(tx, input.providerProfileId);
	if (!listing || (listing.state !== 'grace' && listing.state !== 'unpublished')) return false;
	const price = getConfig('listing-billing.listing_price_cents');
	const open = await findOpenInvoice(tx, input.providerProfileId, 'listing');
	const remainingDue = open ? open.amountCents - open.amountPaidCents : price;
	if (remainingDue <= 0 || (await getCreditBalance(tx, input.providerProfileId)) < remainingDue)
		return false;
	const invoice = await getOrCreateOpenInvoice(tx, {
		providerProfileId: input.providerProfileId,
		lineItem: 'listing',
		amountCents: price,
		now: input.now
	});
	const outcome = await payInvoiceFromCredit(tx, {
		invoice,
		now: input.now,
		correlationId: input.correlationId
	});
	return outcome?.status === 'paid';
}

/**
 * A declined saved-card charge: the invoice is marked failed and the line item follows its failure
 * path (listing → grace, featuring → lapse). Claimed in the ledger like a success, so a replayed
 * decline is a no-op.
 */
export async function recordCardChargeFailure(
	tx: Transaction,
	input: { invoiceId: string; externalId: string; now: Date; correlationId: string }
): Promise<'failed' | 'duplicate' | 'not_pending' | 'invoice_not_found'> {
	const invoice = await lockInvoice(tx, input.invoiceId);
	if (!invoice) return 'invoice_not_found';
	if (invoice.status !== 'pending') return 'not_pending';
	if (!(await claimPaymentEvent(tx, 'paystack', input.externalId, input.now))) return 'duplicate';

	const providerProfileId = invoice.providerProfileId as ProviderProfileId;
	await markInvoiceFailed(tx, invoice.id as InvoiceId, invoice.pspInvoiceRef);
	if (invoice.lineItem === 'listing') {
		await applyListingChargeFailure(tx, {
			providerProfileId,
			invoiceId: invoice.id as InvoiceId,
			amountCents: invoice.amountCents,
			now: input.now,
			correlationId: input.correlationId
		});
		return 'failed';
	}
	await publish(
		tx,
		paymentFailedEvent(
			{
				providerProfileId,
				invoiceId: invoice.id as InvoiceId,
				amountCents: invoice.amountCents,
				lineItem: 'featuring'
			},
			input.correlationId,
			input.now
		)
	);
	await forceLapseFeaturing(tx, {
		providerProfileId,
		now: input.now,
		correlationId: input.correlationId,
		reason: 'payment_failed'
	});
	return 'failed';
}
