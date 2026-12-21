import { describe, expect, it } from 'vitest';
import { availabilityPillLabel, formatRecencyPhrase } from './availability-recency';

describe('availability-recency', () => {
	const now = new Date('2026-09-04T20:00:00.000Z');

	it('formats sub-minute recency as just now', () => {
		expect(formatRecencyPhrase('2026-09-04T19:59:30.000Z', now)).toBe('just now');
	});

	it('formats minute-level recency', () => {
		expect(formatRecencyPhrase('2026-09-04T19:48:00.000Z', now)).toBe('12 min ago');
	});

	it('formats hour-level recency', () => {
		expect(formatRecencyPhrase('2026-09-04T18:00:00.000Z', now)).toBe('2 hr ago');
	});

	it('keeps the availability pill clear of stale update times', () => {
		expect(availabilityPillLabel()).toBe('Available now');
	});

	it('falls back when the availability end time is missing', () => {
		expect(availabilityPillLabel(null)).toBe('Available now');
	});

	it('shows the local availability end time without exposing the last update time', () => {
		expect(availabilityPillLabel('2026-09-04T23:53:00.000Z')).toBe('Available now · until 01:53');
		expect(availabilityPillLabel('invalid')).toBe('Available now');
	});
});
