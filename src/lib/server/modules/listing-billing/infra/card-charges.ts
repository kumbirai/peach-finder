import type { Database } from '../../../db';
import type { InvoiceId, ProviderProfileId } from '../../../shared/ids';
import { Err, Ok, type Result, type UseCaseError } from '../../../shared/result';
import type { PaymentGateway } from '../app/ports';
import type { InvoiceLineItem } from '../domain/invoice';
import {
	getOrCreateOpenInvoice,
	lockInvoice,
	recordInvoiceAttempt,
	type InvoiceRecord
} from './invoice-write';
import { getListingBillingRow } from './listing-billing-write';
import type { PaymentProgress } from '../domain/payment-outcomes';
import { progressFromRecord, progressFromSettlement } from './payment-progress';
import { pspReferenceForInvoice, settlePspTransaction } from './psp-settlement';
import { payInvoiceFromCredit } from './record-payment';
import { priceFor } from './pricing';

/**
 * Opens (or reuses) the line item's invoice and spends any account credit on it first. Returns the
 * invoice still owing, or the outcome when credit alone settled it.
 */
export async function openInvoiceAfterCredit(
	db: Database,
	input: {
		providerProfileId: ProviderProfileId;
		lineItem: InvoiceLineItem;
		now: Date;
		correlationId: string;
	}
): Promise<{ invoice: InvoiceRecord; settled: PaymentProgress | null }> {
	return db.transaction(async (tx) => {
		const invoice = await getOrCreateOpenInvoice(tx, {
			providerProfileId: input.providerProfileId,
			lineItem: input.lineItem,
			amountCents: priceFor(input.lineItem),
			now: input.now
		});
		const fromCredit = await payInvoiceFromCredit(tx, {
			invoice,
			now: input.now,
			correlationId: input.correlationId
		});
		const invoiceId = invoice.id as InvoiceId;
		if (!fromCredit) return { invoice, settled: null };
		const progress = progressFromRecord(invoiceId, fromCredit);
		if (progress.outcome === 'partial') {
			const refreshed = await lockInvoice(tx, invoiceId);
			if (!refreshed) throw new Error(`Invoice ${invoiceId} vanished after a credit payment`);
			return { invoice: refreshed, settled: null };
		}
		return { invoice, settled: progress };
	});
}

/**
 * Charges the saved card for the line item's open invoice (renewals and "pay now"). Paystack
 * answers a saved-card charge synchronously; when the answer is lost the attempt stays open and
 * is resolved with a status check before the card is ever charged again for that invoice.
 */
export async function chargeSavedCard(
	db: Database,
	gateway: PaymentGateway,
	input: {
		providerProfileId: ProviderProfileId;
		lineItem: InvoiceLineItem;
		now: Date;
		correlationId: string;
	}
): Promise<Result<PaymentProgress, UseCaseError>> {
	const listing = await getListingBillingRow(db, input.providerProfileId);
	if (!listing) return Err({ kind: 'not_found', resource: 'listing' });
	if (!listing.pspAuthorizationCode || !listing.pspCustomerEmail) {
		return Err({ kind: 'precondition_failed', reason: 'PAYMENT_METHOD_REQUIRED' });
	}

	const { invoice, settled } = await openInvoiceAfterCredit(db, input);
	if (settled) return Ok(settled);
	const invoiceId = invoice.id as InvoiceId;

	if (invoice.rail === 'card' && invoice.pspInvoiceRef) {
		const prior = await resolvePriorCardAttempt(
			db,
			gateway,
			invoice.pspInvoiceRef,
			invoiceId,
			input
		);
		if (!prior.ok) return prior;
		if (prior.value !== 'retry') return Ok(prior.value);
	}

	const reference = pspReferenceForInvoice(invoiceId);
	await db.transaction((tx) =>
		recordInvoiceAttempt(tx, invoiceId, { rail: 'card', pspInvoiceRef: reference, now: input.now })
	);
	const charge = await gateway.chargeAuthorization({
		authorizationCode: listing.pspAuthorizationCode,
		email: listing.pspCustomerEmail,
		amountCents: invoice.amountCents - invoice.amountPaidCents,
		reference,
		metadata: { providerProfileId: input.providerProfileId, invoiceId }
	});
	if (!charge.ok) {
		return charge.error.kind === 'unavailable' ? Ok({ outcome: 'pending', invoiceId }) : charge;
	}
	const settlement = await settlePspTransaction(db, {
		source: 'paystack',
		transaction: charge.value,
		now: input.now,
		correlationId: input.correlationId
	});
	return Ok(progressFromSettlement(invoiceId, settlement));
}

/**
 * Asks Paystack what happened to an earlier card attempt whose outcome we never learned. Only a
 * charge Paystack never received (or that was abandoned) may be retried; one still in flight
 * blocks a second charge, and a real outcome — paid or declined — is final for this invoice.
 */
async function resolvePriorCardAttempt(
	db: Database,
	gateway: PaymentGateway,
	reference: string,
	invoiceId: InvoiceId,
	input: { now: Date; correlationId: string }
): Promise<Result<PaymentProgress | 'retry', UseCaseError>> {
	const status = await gateway.verifyTransaction(reference);
	if (!status.ok) return status;
	const settlement = await settlePspTransaction(db, {
		source: 'paystack',
		transaction: status.value,
		now: input.now,
		correlationId: input.correlationId
	});
	if (settlement.status === 'attempt_cleared') return Ok('retry');
	if (settlement.status === 'still_pending') {
		return Err({ kind: 'conflict', reason: 'A card payment for this is already being processed.' });
	}
	return Ok(progressFromSettlement(invoiceId, settlement));
}
