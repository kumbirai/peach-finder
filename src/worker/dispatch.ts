import type { Database } from '../lib/server/db';
import { log } from '../lib/server/shared/logger';
import {
	asDomainEvent,
	claimExhaustedUndispatched,
	claimUndispatched,
	deadLetter,
	markDispatched,
	subscribersFor,
	type UndispatchedOutboxRow
} from '../lib/server/shared/outbox';

export type OutboxJob = {
	event: ReturnType<typeof asDomainEvent>;
	subscriber: string;
};

export type OutboxEnqueue = (job: OutboxJob) => Promise<void>;

const MAX_ATTEMPTS = 5;

async function deadLetterExhausted(db: Database): Promise<void> {
	await db.transaction(async (tx) => {
		const exhausted = await claimExhaustedUndispatched(tx, 50);
		for (const row of exhausted) {
			const subs = subscribersFor(row.eventName);
			const targets = subs.length > 0 ? subs : ['(none)'];
			log('warn', 'outbox attempt limit exceeded', {
				eventId: row.eventId,
				eventName: row.eventName,
				attemptCount: row.attemptCount
			});
			for (const subscriber of targets) {
				await deadLetter(tx, row, subscriber, 'attempt limit exceeded');
			}
			await markDispatched(tx, row.eventId);
		}
	});
}

export async function dispatchUndispatched(
	db: Database,
	enqueue: OutboxEnqueue,
	limit = 50
): Promise<UndispatchedOutboxRow[]> {
	await deadLetterExhausted(db);
	const rows = await db.transaction(async (tx) => claimUndispatched(tx, limit));
	for (const row of rows) {
		const subs = subscribersFor(row.eventName);
		if (subs.length === 0) {
			await markDispatched(db, row.eventId);
			continue;
		}
		try {
			for (const subscriber of subs) {
				await enqueue({ event: asDomainEvent(row), subscriber });
			}
			await markDispatched(db, row.eventId);
		} catch (error) {
			const reason = error instanceof Error ? error.message : 'unknown';
			log('error', 'outbox enqueue failed', {
				eventId: row.eventId,
				eventName: row.eventName,
				attemptCount: row.attemptCount,
				err: reason
			});
			if (row.attemptCount >= MAX_ATTEMPTS) {
				for (const subscriber of subs) {
					await deadLetter(db, row, subscriber, reason);
				}
				await markDispatched(db, row.eventId);
			}
		}
	}
	return rows;
}
