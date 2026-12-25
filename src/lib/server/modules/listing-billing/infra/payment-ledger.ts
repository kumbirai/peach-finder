import type { Transaction } from '../../../db';
import type { PaymentEventSource } from '../domain/payment-rails';
import { processedPaymentEvents } from './schema';

/**
 * Claims an external payment fact inside the caller's transaction. Returns false when it was
 * already processed — a replayed webhook, a re-applied statement line, a repeated redemption.
 * Because the claim commits or rolls back with the state change, there is no window in which the
 * ledger says "done" but the payment did not land (billing LLD §6).
 */
export async function claimPaymentEvent(
	tx: Transaction,
	source: PaymentEventSource,
	externalId: string,
	now: Date
): Promise<boolean> {
	const inserted = await tx
		.insert(processedPaymentEvents)
		.values({ source, externalId, processedAt: now })
		.onConflictDoNothing()
		.returning({ externalId: processedPaymentEvents.externalId });
	return inserted.length > 0;
}
