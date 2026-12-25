import type { Database } from '../../../db';
import type { OpenBankingWebhook } from '../app/ports';
import { recordAuthorizationRefundOutcome } from './authorization-refunds';
import {
	invoiceIdFromPspReference,
	settlePspTransaction,
	type PspSettlement
} from './psp-settlement';
import { recordPspInvoiceRefund, type PspRefundOutcome } from './refunds';
import type { PaystackWebhookEvent } from './webhook-signature';

export type WebhookProcessResult =
	| { status: 'ignored'; reason: string }
	| { status: 'processed'; settlement: PspSettlement['status'] }
	| { status: 'processed'; refund: PspRefundOutcome | 'authorization_refund' };

/**
 * A verified Paystack webhook (signature checked at the route, before anything is read). Charge
 * outcomes settle invoices and refund outcomes record refunds; either way the event is keyed in
 * the payment ledger, so a replayed event changes nothing twice.
 */
export async function processPaystackWebhook(
	db: Database,
	event: PaystackWebhookEvent,
	correlationId: string,
	now: Date
): Promise<WebhookProcessResult> {
	if (event.event === 'refund.processed' || event.event === 'refund.failed') {
		return processRefundEvent(db, event, correlationId, now);
	}
	if (event.event !== 'charge.success' && event.event !== 'charge.failed') {
		return { status: 'ignored', reason: 'unsupported_event' };
	}
	const reference = event.data.reference;
	if (!reference) return { status: 'ignored', reason: 'missing_reference' };
	const settlement = await settlePspTransaction(db, {
		source: 'paystack',
		transaction: {
			reference,
			status: event.event === 'charge.success' ? 'success' : 'failed',
			amountCents: event.data.amount ?? null,
			currency: event.data.currency ?? null,
			channel: event.data.channel ?? null
		},
		now,
		correlationId
	});
	return { status: 'processed', settlement: settlement.status };
}

/**
 * `refund.processed` / `refund.failed`. A refund of a card-authorization charge closes that
 * refund request; a processed refund of an invoice transaction (issued in the Paystack dashboard)
 * is recorded on the invoice. Other refund states change nothing — money has not moved yet.
 */
async function processRefundEvent(
	db: Database,
	event: PaystackWebhookEvent,
	correlationId: string,
	now: Date
): Promise<WebhookProcessResult> {
	const { transaction_reference: transactionReference, amount, currency } = event.data;
	if (!transactionReference) return { status: 'ignored', reason: 'missing_reference' };
	const status = event.event === 'refund.processed' ? 'processed' : 'failed';
	if (
		await recordAuthorizationRefundOutcome(db, { transactionReference, status, now, correlationId })
	) {
		return { status: 'processed', refund: 'authorization_refund' };
	}
	if (status === 'failed') return { status: 'ignored', reason: 'refund_failed' };
	const invoiceId = invoiceIdFromPspReference(transactionReference);
	if (!invoiceId) return { status: 'ignored', reason: 'unknown_reference' };
	if (currency !== 'ZAR' || amount === undefined) {
		return { status: 'ignored', reason: 'amount_mismatch' };
	}
	const refund = await recordPspInvoiceRefund(db, {
		invoiceId,
		refundKey: `refund:${event.data.refund_reference ?? `${transactionReference}:${amount}`}`,
		transactionReference,
		amountCents: amount,
		now,
		correlationId
	});
	return { status: 'processed', refund };
}

/** A verified open-banking webhook (the adapter checks the signature while parsing). */
export async function processOpenBankingWebhook(
	db: Database,
	event: OpenBankingWebhook,
	correlationId: string,
	now: Date
): Promise<WebhookProcessResult> {
	const settlement = await settlePspTransaction(db, {
		source: 'open_banking',
		transaction: {
			reference: event.reference,
			status: event.status,
			amountCents: event.amountCents,
			currency: event.currency,
			channel: 'open_banking'
		},
		now,
		correlationId
	});
	return { status: 'processed', settlement: settlement.status };
}
