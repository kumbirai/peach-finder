import { describe, expect, it } from 'vitest';
import { addDaysUtc, addMonthsUtc, dayInGrace, graceEndsAt } from './subscription-state';

describe('subscription-state domain', () => {
	it('computes day-in-grace for dunning offsets', () => {
		const ends = new Date('2026-09-08T12:00:00.000Z');
		const now = new Date('2026-09-02T12:00:00.000Z');
		expect(dayInGrace(ends, 7, now)).toBe(2);
	});

	it('adds UTC days for grace end calculation', () => {
		const start = new Date('2026-09-01T00:00:00.000Z');
		expect(addDaysUtc(start, 7).toISOString()).toBe('2026-09-08T00:00:00.000Z');
		expect(graceEndsAt(start, 7).toISOString()).toBe('2026-09-08T00:00:00.000Z');
	});

	it('adds UTC months for billing periods', () => {
		expect(addMonthsUtc(new Date('2026-09-15T08:00:00.000Z'), 1).toISOString()).toBe(
			'2026-10-15T08:00:00.000Z'
		);
	});
});
