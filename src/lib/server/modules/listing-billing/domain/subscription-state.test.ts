import { describe, expect, it } from 'vitest';
import {
	addDaysUtc,
	addMonthsUtc,
	dayInGrace,
	featuringCoverHasEnded,
	graceEndsAt,
	graceHasExpired,
	listingCoverHasEnded
} from './subscription-state';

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

	it('treats listing cover as ended only after the stored trial or paid-period instant', () => {
		const now = new Date('2026-12-01T00:00:00.000Z');
		expect(
			listingCoverHasEnded({
				state: 'paid_listed',
				trialEndsAt: null,
				currentPeriodEndsAt: new Date('2026-12-11T00:00:00.000Z'),
				now
			})
		).toBe(false);
		expect(
			listingCoverHasEnded({
				state: 'paid_listed',
				trialEndsAt: null,
				currentPeriodEndsAt: new Date('2026-11-30T00:00:00.000Z'),
				now
			})
		).toBe(true);
		expect(
			listingCoverHasEnded({
				state: 'free_listed',
				trialEndsAt: new Date('2026-12-02T00:00:00.000Z'),
				currentPeriodEndsAt: null,
				now
			})
		).toBe(false);
	});

	it('does not treat a re-armed grace window as expired', () => {
		const now = new Date('2026-12-08T00:00:00.000Z');
		expect(graceHasExpired(new Date('2026-12-07T00:00:00.000Z'), now)).toBe(true);
		expect(graceHasExpired(new Date('2026-12-15T00:00:00.000Z'), now)).toBe(false);
		expect(graceHasExpired(null, now)).toBe(false);
	});

	it('treats featuring as due once its period end is in the past', () => {
		const now = new Date('2026-12-01T00:00:00.000Z');
		expect(featuringCoverHasEnded(new Date('2026-12-02T00:00:00.000Z'), now)).toBe(false);
		expect(featuringCoverHasEnded(new Date('2026-11-30T00:00:00.000Z'), now)).toBe(true);
		expect(featuringCoverHasEnded(null, now)).toBe(true);
	});
});
