import { describe, expect, it } from 'vitest';
import { retryDelayMs } from './retry-backoff';

describe('retryDelayMs', () => {
	it('doubles from five minutes', () => {
		expect([1, 2, 3, 4].map(retryDelayMs)).toEqual([300_000, 600_000, 1_200_000, 2_400_000]);
	});

	it('never waits more than a day', () => {
		expect(retryDelayMs(10)).toBe(86_400_000);
		expect(retryDelayMs(40)).toBe(86_400_000);
	});

	it('rejects non-positive attempt counts', () => {
		expect(() => retryDelayMs(0)).toThrow();
		expect(() => retryDelayMs(1.5)).toThrow();
	});
});
