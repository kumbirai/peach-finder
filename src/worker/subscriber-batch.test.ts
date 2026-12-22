import { describe, expect, it } from 'vitest';
import { runSubscriberBatch, type SubscriberJob } from './subscriber-batch';

function job(id: string): SubscriberJob {
	return {
		id,
		retryCount: 0,
		data: {
			subscriber: 'discovery-search.exclude-blocker',
			event: {
				eventId: id,
				eventName: 'UserBlocked',
				version: 1,
				occurredAt: '2026-09-05T10:00:00.000Z',
				correlationId: `corr-${id}`,
				payload: {}
			}
		} as SubscriberJob['data']
	};
}

describe('runSubscriberBatch', () => {
	it('fails only the job that threw and still runs later jobs in fetch order', async () => {
		const handled: string[] = [];
		const failed: Array<{ id: string; message: string }> = [];

		await runSubscriberBatch(
			[job('a'), job('b'), job('c')],
			async (current) => {
				handled.push(current.id);
				if (current.id === 'b') throw new Error('projection write failed');
			},
			async (current, error) => {
				failed.push({ id: current.id, message: (error as Error).message });
			}
		);

		expect(handled).toEqual(['a', 'b', 'c']);
		expect(failed).toEqual([{ id: 'b', message: 'projection write failed' }]);
	});

	it('surfaces a failure to record the failed job so pg-boss retries the batch', async () => {
		await expect(
			runSubscriberBatch(
				[job('a')],
				async () => {
					throw new Error('handler failed');
				},
				async () => {
					throw new Error('database unavailable');
				}
			)
		).rejects.toThrow('database unavailable');
	});
});
