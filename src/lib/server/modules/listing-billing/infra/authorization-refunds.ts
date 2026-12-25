import { and, asc, eq, lte } from 'drizzle-orm';
import type { Database } from '../../../db';
import { writeAudit } from '../../../shared/audit';
import { newId, type ProviderProfileId } from '../../../shared/ids';
import { log } from '../../../shared/logger';
import type { PaymentGateway, PspRefund } from '../app/ports';
import { MAX_REFUND_ATTEMPTS, retryDelayMs } from '../domain/retry-backoff';
import { cardAuthorizationRefunds } from './schema';

type RefundRow = typeof cardAuthorizationRefunds.$inferSelect;
type RefundStatus = 'pending' | 'requested' | 'processed' | 'failed';

const MERCHANT_NOTE = 'Refund of the R1 check made when you saved your card on Peach Finder.';
const BATCH_SIZE = 50;

/**
 * Queues the refund of the small charge Paystack makes to save a card (billing LLD §13.8). Queued,
 * not sent inline, so a Paystack outage never fails the card save and a lost response is retried.
 * The transaction reference is unique: saving the same authorization twice queues one refund.
 */
export async function queueAuthorizationRefund(
	db: Database,
	input: {
		providerProfileId: ProviderProfileId;
		transactionReference: string;
		amountCents: number;
		now: Date;
	}
): Promise<void> {
	await db
		.insert(cardAuthorizationRefunds)
		.values({
			id: newId(),
			providerProfileId: input.providerProfileId,
			transactionReference: input.transactionReference,
			refundReference: `pfr-${crypto.randomUUID().replace(/-/g, '')}`,
			amountCents: input.amountCents,
			status: 'pending',
			nextAttemptAt: input.now,
			createdAt: input.now,
			updatedAt: input.now
		})
		.onConflictDoNothing();
}

/** Sends every due refund request. Returns how many reached Paystack or a final state. */
export async function processDueAuthorizationRefunds(
	db: Database,
	gateway: PaymentGateway,
	input: { now: Date; correlationId: string }
): Promise<number> {
	const due = await db
		.select()
		.from(cardAuthorizationRefunds)
		.where(
			and(
				eq(cardAuthorizationRefunds.status, 'pending'),
				lte(cardAuthorizationRefunds.nextAttemptAt, input.now)
			)
		)
		.orderBy(asc(cardAuthorizationRefunds.nextAttemptAt))
		.limit(BATCH_SIZE);
	let settled = 0;
	for (const row of due) {
		if (await attemptRefund(db, gateway, row, input)) settled += 1;
	}
	return settled;
}

async function attemptRefund(
	db: Database,
	gateway: PaymentGateway,
	row: RefundRow,
	input: { now: Date; correlationId: string }
): Promise<boolean> {
	// After an earlier attempt the refund may exist although we never heard back: look first.
	const existing = row.attempts > 0 ? await gateway.findRefund(row.refundReference) : null;
	if (existing && !existing.ok) return reschedule(db, row, 'Paystack unreachable', input);
	const known = existing?.ok ? existing.value : null;
	const outcome = known
		? { ok: true as const, value: known }
		: await gateway.refundTransaction({
				transactionReference: row.transactionReference,
				refundReference: row.refundReference,
				amountCents: row.amountCents,
				merchantNote: MERCHANT_NOTE
			});
	if (!outcome.ok) return reschedule(db, row, 'Paystack unreachable', input);
	await settle(db, row, { refund: outcome.value, attempts: row.attempts + 1 }, input);
	return true;
}

function statusFor(refund: PspRefund): RefundStatus {
	switch (refund.status) {
		case 'processed':
			return 'processed';
		case 'failed':
		case 'rejected':
			return 'failed';
		case 'pending':
		case 'processing':
			return 'requested';
	}
}

async function settle(
	db: Database,
	row: RefundRow,
	result: { refund: PspRefund; attempts: number },
	input: { now: Date; correlationId: string }
): Promise<void> {
	const { refund, attempts } = result;
	const status = statusFor(refund);
	const lastError = refund.status === 'rejected' ? refund.message : null;
	await db.transaction(async (tx) => {
		await tx
			.update(cardAuthorizationRefunds)
			.set({ status, attempts, lastError, updatedAt: input.now })
			.where(eq(cardAuthorizationRefunds.id, row.id));
		if (status === 'failed') {
			await writeAudit(tx, {
				actorId: null,
				actorRole: 'system',
				action: 'listing-billing.authorization_refund_failed',
				targetType: 'card_authorization_refund',
				targetId: row.id,
				metadata: { transactionReference: row.transactionReference, reason: lastError },
				correlationId: input.correlationId
			});
		}
	});
	if (status === 'failed') {
		log('error', 'card authorization refund refused', {
			refundId: row.id,
			reason: lastError ?? 'failed at processor'
		});
	}
}

async function reschedule(
	db: Database,
	row: RefundRow,
	reason: string,
	input: { now: Date; correlationId: string }
): Promise<boolean> {
	const attempts = row.attempts + 1;
	if (attempts >= MAX_REFUND_ATTEMPTS) {
		const refund: PspRefund = {
			status: 'rejected',
			message: `${reason} after ${attempts} attempts`
		};
		await settle(db, row, { refund, attempts }, input);
		return true;
	}
	await db
		.update(cardAuthorizationRefunds)
		.set({
			attempts,
			lastError: reason,
			nextAttemptAt: new Date(input.now.getTime() + retryDelayMs(attempts)),
			updatedAt: input.now
		})
		.where(eq(cardAuthorizationRefunds.id, row.id));
	return false;
}

/**
 * A Paystack `refund.processed` / `refund.failed` webhook for an authorization charge. Returns
 * false when the transaction is not a card authorization we refund (an invoice refund instead).
 */
export async function recordAuthorizationRefundOutcome(
	db: Database,
	input: {
		transactionReference: string;
		status: 'processed' | 'failed';
		now: Date;
		correlationId: string;
	}
): Promise<boolean> {
	const rows = await db
		.select()
		.from(cardAuthorizationRefunds)
		.where(eq(cardAuthorizationRefunds.transactionReference, input.transactionReference))
		.limit(1);
	const row = rows[0];
	if (!row) return false;
	if (row.status === 'processed' || row.status === input.status) return true;
	await settle(db, row, { refund: { status: input.status }, attempts: row.attempts }, input);
	return true;
}
