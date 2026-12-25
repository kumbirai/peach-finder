import { eq } from 'drizzle-orm';
import type { Database, Transaction } from '../../../db';
import { formatRand } from '../../../../format-rand';
import { writeAudit } from '../../../shared/audit';
import { newId, type ProviderProfileId, type UserId } from '../../../shared/ids';
import { log } from '../../../shared/logger';
import { Err, Ok, type Result, type UseCaseError } from '../../../shared/result';
import { lockListing } from './billing-transitions';
import { appendCreditEntry, getCreditBalance } from './credit-ledger';
import { lockInvoice, type InvoiceRecord } from './invoice-write';
import { claimPaymentEvent } from './payment-ledger';
import { settleOverdueListingFromCredit } from './record-payment';
import { invoices } from './schema';

export type RefundMethod = 'bank_transfer' | 'credit';

/** Rails refunded outside the PSP dashboard. Card and Paystack EFT refunds stay in Paystack (SR-INT-03). */
const RECORDABLE_RAILS = new Set(['manual_eft', 'voucher', 'credit']);

function invalid(path: string, message: string): UseCaseError {
	return { kind: 'validation_failed', issues: [{ path, message }] };
}

/**
 * Records a refund an admin has made for a non-card invoice (FR-ADM-10): paid out by bank
 * transfer, or returned as account credit. Recording does not move money — the admin already has,
 * or credit is added here. Refunds are bookkeeping and never change listing state.
 */
export async function recordInvoiceRefund(
	db: Database,
	input: {
		invoiceId: string;
		amountCents: number;
		method: RefundMethod;
		reason: string;
		admin: { id: UserId };
		now: Date;
		correlationId: string;
	}
): Promise<Result<{ refundedCents: number; fullyRefunded: boolean }, UseCaseError>> {
	const reason = input.reason.trim();
	if (!reason) return Err(invalid('reason', 'Record why this refund was made.'));
	if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
		return Err(invalid('amount', 'Enter a refund amount greater than zero.'));
	}
	return db.transaction(async (tx) => {
		const invoice = await lockInvoice(tx, input.invoiceId);
		if (!invoice) return Err({ kind: 'not_found', resource: 'invoice' });
		if (invoice.status !== 'paid' && invoice.status !== 'refunded') {
			return Err({ kind: 'precondition_failed', reason: 'Only a paid invoice can be refunded.' });
		}
		if (!invoice.rail || !RECORDABLE_RAILS.has(invoice.rail)) {
			return Err({
				kind: 'precondition_failed',
				reason: 'Refund card and Paystack payments from the Paystack dashboard.'
			});
		}
		if (invoice.rail === 'credit' && input.method !== 'credit') {
			return Err({
				kind: 'precondition_failed',
				reason: 'A payment made from account credit can only be refunded to credit.'
			});
		}
		const refundable = invoice.amountPaidCents - invoice.refundedCents;
		if (input.amountCents > refundable) {
			return Err(
				invalid(
					'amount',
					`At most ${formatRand(refundable)} of this invoice can still be refunded.`
				)
			);
		}

		const applied = await applyInvoiceRefund(tx, {
			invoice,
			amountCents: input.amountCents,
			method: input.method,
			reason,
			actor: { id: input.admin.id, role: 'admin' },
			now: input.now,
			correlationId: input.correlationId
		});
		return Ok(applied);
	});
}

type RecordedRefundMethod = RefundMethod | 'paystack';

/**
 * Applies a refund to an invoice: refunded amount, `refunded` once nothing is left, credit when
 * refunded to credit, and the audit entry. Callers hold the invoice lock and have checked
 * `amountCents` against what is still refundable. Listing state never changes.
 */
async function applyInvoiceRefund(
	tx: Transaction,
	input: {
		invoice: InvoiceRecord;
		amountCents: number;
		method: RecordedRefundMethod;
		reason: string;
		actor: { id: UserId; role: 'admin' } | { id: null; role: 'system' };
		now: Date;
		correlationId: string;
		metadata?: Record<string, unknown>;
	}
): Promise<{ refundedCents: number; fullyRefunded: boolean }> {
	const { invoice } = input;
	const refundedCents = invoice.refundedCents + input.amountCents;
	const fullyRefunded = refundedCents === invoice.amountPaidCents;
	await tx
		.update(invoices)
		.set({ refundedCents, ...(fullyRefunded ? { status: 'refunded' } : {}) })
		.where(eq(invoices.id, invoice.id));
	if (input.method === 'credit') {
		const providerProfileId = invoice.providerProfileId as ProviderProfileId;
		await appendCreditEntry(tx, {
			providerProfileId,
			amountCents: input.amountCents,
			reason: 'refunded_to_credit',
			sourceRef: `${invoice.id}:${refundedCents}`,
			now: input.now,
			correlationId: input.correlationId
		});
		await settleOverdueListingFromCredit(tx, {
			providerProfileId,
			now: input.now,
			correlationId: input.correlationId
		});
	}
	await writeAudit(tx, {
		actorId: input.actor.id,
		actorRole: input.actor.role,
		action: 'listing-billing.refund_recorded',
		targetType: 'invoice',
		targetId: invoice.id,
		reason: input.reason,
		metadata: {
			amountCents: input.amountCents,
			method: input.method,
			refundedCents,
			fullyRefunded,
			...input.metadata
		},
		correlationId: input.correlationId
	});
	return { refundedCents, fullyRefunded };
}

export type PspRefundOutcome = 'recorded' | 'duplicate' | 'invoice_not_found' | 'nothing_to_refund';

/**
 * A refund Paystack reports as processed (`refund.processed`) for one of our invoice transactions
 * — made from the Paystack dashboard, which is where card and Paystack-EFT refunds are issued
 * (SR-INT-03). Claimed in the payment ledger, so a webhook retry records it once. An amount above
 * what is still refundable is capped and logged: Paystack is the source of truth for the money.
 */
export async function recordPspInvoiceRefund(
	db: Database,
	input: {
		invoiceId: string;
		refundKey: string;
		transactionReference: string;
		amountCents: number;
		now: Date;
		correlationId: string;
	}
): Promise<PspRefundOutcome> {
	return db.transaction(async (tx) => {
		const invoice = await lockInvoice(tx, input.invoiceId);
		if (!invoice) return 'invoice_not_found';
		if (!(await claimPaymentEvent(tx, 'paystack', input.refundKey, input.now))) return 'duplicate';
		const refundable = invoice.amountPaidCents - invoice.refundedCents;
		const amountCents = Math.min(input.amountCents, refundable);
		if (amountCents < input.amountCents) {
			log('warn', 'paystack refund larger than the invoice can take', {
				invoiceId: invoice.id,
				reportedCents: input.amountCents,
				refundableCents: refundable
			});
		}
		if (amountCents <= 0) return 'nothing_to_refund';
		await applyInvoiceRefund(tx, {
			invoice,
			amountCents,
			method: 'paystack',
			reason: 'Refunded in the Paystack dashboard',
			actor: { id: null, role: 'system' },
			now: input.now,
			correlationId: input.correlationId,
			metadata: { transactionReference: input.transactionReference }
		});
		return 'recorded';
	});
}

/**
 * Records credit paid back to a provider in cash (FR-MONET-11: credit leaves only through an
 * admin-recorded refund). Holds the listing lock so it cannot race a credit spend.
 */
export async function recordCreditPayout(
	db: Database,
	input: {
		providerProfileId: ProviderProfileId;
		amountCents: number;
		reason: string;
		admin: { id: UserId };
		now: Date;
		correlationId: string;
	}
): Promise<Result<{ balanceCents: number }, UseCaseError>> {
	const reason = input.reason.trim();
	if (!reason) return Err(invalid('reason', 'Record why this credit was paid out.'));
	if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
		return Err(invalid('amount', 'Enter an amount greater than zero.'));
	}
	return db.transaction(async (tx) => {
		const listing = await lockListing(tx, input.providerProfileId);
		if (!listing) return Err({ kind: 'not_found', resource: 'listing' });
		const balance = await getCreditBalance(tx, input.providerProfileId);
		if (input.amountCents > balance) {
			return Err(invalid('amount', `The credit balance is only ${formatRand(balance)}.`));
		}
		const payoutId = newId();
		await appendCreditEntry(tx, {
			providerProfileId: input.providerProfileId,
			amountCents: -input.amountCents,
			reason: 'paid_out',
			sourceRef: payoutId,
			now: input.now,
			correlationId: input.correlationId
		});
		await writeAudit(tx, {
			actorId: input.admin.id,
			actorRole: 'admin',
			action: 'listing-billing.credit_paid_out',
			targetType: 'subscription',
			targetId: input.providerProfileId,
			reason,
			metadata: { amountCents: input.amountCents, payoutId },
			correlationId: input.correlationId
		});
		return Ok({ balanceCents: balance - input.amountCents });
	});
}
