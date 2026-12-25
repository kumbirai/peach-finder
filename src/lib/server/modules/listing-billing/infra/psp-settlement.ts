import type { Database } from '../../../db';
import type { InvoiceId } from '../../../shared/ids';
import { log } from '../../../shared/logger';
import type { PspTransaction } from '../app/ports';
import type { SettlementRail } from '../domain/payment-rails';
import { clearInvoiceAttempt, lockInvoice } from './invoice-write';
import {
	recordCardChargeFailure,
	recordPayment,
	type RecordPaymentOutcome
} from './record-payment';

const REFERENCE_PATTERN =
	/^pf-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-[0-9a-z]{8}$/;

/**
 * A PSP transaction reference that names its invoice: `pf-<invoice uuid>-<8 random>`. Every
 * attempt gets a fresh suffix (PSPs require unique references), yet any attempt — even a stale
 * one — still resolves to its invoice.
 */
export function pspReferenceForInvoice(invoiceId: InvoiceId): string {
	const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
	return `pf-${invoiceId}-${suffix}`;
}

export function invoiceIdFromPspReference(reference: string): string | null {
	return REFERENCE_PATTERN.exec(reference)?.[1] ?? null;
}

export type PspSource = 'paystack' | 'open_banking';

export type PspSettlement =
	| { status: 'unknown_reference' }
	| { status: 'amount_mismatch' }
	| { status: 'still_pending' }
	| { status: 'attempt_cleared' }
	| { status: 'declined'; result: Awaited<ReturnType<typeof recordCardChargeFailure>> }
	| RecordPaymentOutcome;

function railFor(source: PspSource, channel: string | null): SettlementRail {
	if (source === 'open_banking') return 'open_banking';
	return channel === 'card' ? 'card' : 'paystack_eft';
}

/**
 * Applies what a PSP reports about one of our transactions — from a webhook, a callback verify, a
 * synchronous card charge, or the daily status check. All four routes end here, keyed by the
 * transaction reference, so a success seen twice (charge response then webhook) lands once.
 */
export async function settlePspTransaction(
	db: Database,
	input: { source: PspSource; transaction: PspTransaction; now: Date; correlationId: string }
): Promise<PspSettlement> {
	const { transaction } = input;
	const invoiceId = invoiceIdFromPspReference(transaction.reference);
	if (!invoiceId) return { status: 'unknown_reference' };

	switch (transaction.status) {
		case 'pending':
			return { status: 'still_pending' };
		case 'success': {
			if (transaction.currency !== 'ZAR' || transaction.amountCents === null) {
				log('error', 'psp success with unexpected amount or currency', {
					reference: transaction.reference,
					currency: transaction.currency,
					source: input.source
				});
				return { status: 'amount_mismatch' };
			}
			const amountCents = transaction.amountCents;
			return db.transaction((tx) =>
				recordPayment(tx, {
					invoiceId,
					source: input.source,
					externalId: `success:${transaction.reference}`,
					rail: railFor(input.source, transaction.channel),
					amountCents,
					externalRef: transaction.reference,
					now: input.now,
					correlationId: input.correlationId
				})
			);
		}
		case 'failed':
			if (input.source === 'paystack' && transaction.channel === 'card') {
				return {
					status: 'declined',
					result: await db.transaction((tx) =>
						recordCardChargeFailure(tx, {
							invoiceId,
							externalId: `failed:${transaction.reference}`,
							now: input.now,
							correlationId: input.correlationId
						})
					)
				};
			}
			return clearAttempt(db, invoiceId, transaction.reference);
		case 'abandoned':
		case 'not_found':
			return clearAttempt(db, invoiceId, transaction.reference);
	}
}

/**
 * A hosted checkout that failed or was abandoned, or a charge the PSP never received, frees the
 * invoice for another attempt. Only the attempt the invoice still points at is cleared.
 */
async function clearAttempt(
	db: Database,
	invoiceId: string,
	reference: string
): Promise<PspSettlement> {
	return db.transaction(async (tx) => {
		const invoice = await lockInvoice(tx, invoiceId);
		if (!invoice) return { status: 'unknown_reference' } as const;
		if (invoice.status === 'pending' && invoice.pspInvoiceRef === reference) {
			await clearInvoiceAttempt(tx, invoice.id as InvoiceId);
			return { status: 'attempt_cleared' } as const;
		}
		return { status: 'still_pending' } as const;
	});
}
