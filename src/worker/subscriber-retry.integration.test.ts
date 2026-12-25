import { describe, expect, it } from 'vitest';
import PgBoss from 'pg-boss';
import { withTestDatabase } from '../lib/server/db/test-harness';
import { OUTBOX_SUBSCRIBER_SEND_OPTIONS } from './subscriber-batch';

const QUEUE = 'outbox-subscriber';

describe('outbox subscriber retry policy (shared-kernel §6.3)', () => {
	it('defers a failed subscriber job with backoff instead of retrying it immediately', async () => {
		await withTestDatabase(async () => {
			const boss = new PgBoss({ connectionString: process.env.DATABASE_URL! });
			await boss.start();
			try {
				await boss.createQueue(QUEUE);
				const jobId = await boss.send(QUEUE, { probe: true }, OUTBOX_SUBSCRIBER_SEND_OPTIONS);
				const [fetched] = await boss.fetch(QUEUE);
				expect(fetched?.id).toBe(jobId);

				await boss.fail(QUEUE, jobId!, { message: 'transient projection failure' });

				const job = await boss.getJobById(QUEUE, jobId!);
				expect(job?.state).toBe('retry');
				expect(job?.retryLimit).toBe(4);
				expect(job?.retryBackoff).toBe(true);
				expect(job!.startAfter.getTime()).toBeGreaterThan(Date.now());
				// A retry that is not due yet is not handed to the next poll.
				expect(await boss.fetch(QUEUE)).toHaveLength(0);
			} finally {
				await boss.stop({ graceful: false, wait: true });
			}
		});
	});
});
