import { eq, sql } from 'drizzle-orm';
import type { Database, Transaction } from '../../../db';
import { newId, type ProviderProfileId } from '../../../shared/ids';
import { publish } from '../../../shared/outbox';
import type { CreditReason } from '../domain/credit';
import { creditChangedEvent } from './billing-events';
import { creditEntries } from './schema';

export async function getCreditBalance(
	db: Database | Transaction,
	providerProfileId: ProviderProfileId
): Promise<number> {
	const rows = await db
		.select({ balance: sql<number>`coalesce(sum(${creditEntries.amountCents}), 0)::int` })
		.from(creditEntries)
		.where(eq(creditEntries.providerProfileId, providerProfileId));
	return rows[0]?.balance ?? 0;
}

export class InsufficientCreditError extends Error {
	constructor(balance: number, requested: number) {
		super(`Credit balance ${balance} cannot cover ${requested}`);
		this.name = 'InsufficientCreditError';
	}
}

/**
 * Appends one credit entry and announces the new balance. Callers must hold the provider's listing
 * row lock (spending) or an invoice lock (receiving) so concurrent spends cannot overdraw. The
 * unique `(reason, source_ref)` makes re-processing the same external fact a no-op: returns false.
 */
export async function appendCreditEntry(
	tx: Transaction,
	input: {
		providerProfileId: ProviderProfileId;
		amountCents: number;
		reason: CreditReason;
		sourceRef: string;
		now: Date;
		correlationId: string;
	}
): Promise<boolean> {
	if (!Number.isInteger(input.amountCents) || input.amountCents === 0) {
		throw new Error('Credit entries are non-zero integer cents');
	}
	const before = await getCreditBalance(tx, input.providerProfileId);
	if (before + input.amountCents < 0) {
		throw new InsufficientCreditError(before, -input.amountCents);
	}
	const inserted = await tx
		.insert(creditEntries)
		.values({
			id: newId(),
			providerProfileId: input.providerProfileId,
			amountCents: input.amountCents,
			reason: input.reason,
			sourceRef: input.sourceRef,
			createdAt: input.now
		})
		.onConflictDoNothing()
		.returning({ id: creditEntries.id });
	if (inserted.length === 0) return false;

	await publish(
		tx,
		creditChangedEvent(
			{
				providerProfileId: input.providerProfileId,
				balanceCents: before + input.amountCents,
				changeCents: input.amountCents,
				reason: input.reason
			},
			input.correlationId,
			input.now
		)
	);
	return true;
}
