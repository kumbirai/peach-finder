import type { OutboxJob } from './dispatch';

/**
 * Subscriber jobs fetched per poll. pg-boss takes one job per polling interval by default
 * (about 0.5 jobs/s), far below the HLD's 20 msg/s design point once events fan out.
 */
export const OUTBOX_SUBSCRIBER_BATCH_SIZE = 50;

export type SubscriberJob = {
	id: string;
	data: OutboxJob;
	/** 0 on the first attempt; pg-boss only returns it when the worker asks for metadata. */
	retryCount: number;
};

/**
 * pg-boss fails every job in a batch when the callback throws, which would retry (and
 * eventually dead-letter) jobs that already succeeded. Run jobs in fetch order and fail only
 * the one that threw; the rest complete with the batch.
 */
export async function runSubscriberBatch(
	jobs: readonly SubscriberJob[],
	handle: (job: SubscriberJob) => Promise<void>,
	fail: (job: SubscriberJob, error: unknown) => Promise<void>
): Promise<void> {
	for (const job of jobs) {
		try {
			await handle(job);
		} catch (error) {
			await fail(job, error);
		}
	}
}
