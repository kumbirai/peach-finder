import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { withTestDatabase } from '../lib/server/db/test-harness';
import { asInstant } from '../lib/server/shared/clock';
import { newId } from '../lib/server/shared/ids';
import { publish } from '../lib/server/shared/outbox';
import { outbox, outboxDeadLetter } from '../lib/server/shared/schema';
import { dispatchUndispatched } from './dispatch';

describe('outbox dispatch attempt limit', () => {
	it('dead-letters a row left undispatched after the final claim', async () => {
		await withTestDatabase(async (db) => {
			const eventId = newId<'OutboxEventId'>();
			await db.transaction(async (tx) => {
				await publish(tx, {
					eventId,
					eventName: 'ConfigChanged',
					version: 1,
					occurredAt: asInstant(new Date().toISOString()),
					payload: { configKey: 'listing-billing.trial_period_days', newValue: 14 },
					correlationId: 'exhausted-claim'
				});
			});
			await db.update(outbox).set({ attemptCount: 5 }).where(eq(outbox.eventId, eventId));

			const jobs: string[] = [];
			await dispatchUndispatched(db, async (job) => {
				jobs.push(job.subscriber);
			});

			expect(jobs).toEqual([]);
			const [row] = await db.select().from(outbox).where(eq(outbox.eventId, eventId));
			expect(row?.dispatchedAt).not.toBeNull();
			const letters = await db
				.select()
				.from(outboxDeadLetter)
				.where(eq(outboxDeadLetter.eventId, eventId));
			expect(letters).toHaveLength(1);
			expect(letters[0]?.subscriber).toBe('platform-configuration.config-cache');
			expect(letters[0]?.failedReason).toBe('attempt limit exceeded');
		});
	});

	it('dead-letters when the final enqueue attempt fails', async () => {
		await withTestDatabase(async (db) => {
			const eventId = newId<'OutboxEventId'>();
			await db.transaction(async (tx) => {
				await publish(tx, {
					eventId,
					eventName: 'ConfigChanged',
					version: 1,
					occurredAt: asInstant(new Date().toISOString()),
					payload: { configKey: 'listing-billing.trial_period_days', newValue: 14 },
					correlationId: 'final-enqueue'
				});
			});
			await db.update(outbox).set({ attemptCount: 4 }).where(eq(outbox.eventId, eventId));

			await dispatchUndispatched(db, async () => {
				throw new Error('broker down');
			});

			const [row] = await db.select().from(outbox).where(eq(outbox.eventId, eventId));
			expect(row?.attemptCount).toBe(5);
			expect(row?.dispatchedAt).not.toBeNull();
			const letters = await db
				.select()
				.from(outboxDeadLetter)
				.where(eq(outboxDeadLetter.eventId, eventId));
			expect(letters).toHaveLength(1);
			expect(letters[0]?.failedReason).toBe('broker down');
		});
	});
});
