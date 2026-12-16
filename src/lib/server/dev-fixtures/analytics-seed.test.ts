import { describe, expect, it } from 'vitest';
import { dashboardFixtureInstants } from './analytics-seed';

function window(now: Date, rangeDays: number): { start: Date; end: Date } {
	const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
	const start = new Date(end);
	start.setUTCDate(start.getUTCDate() - rangeDays);
	return { start, end };
}

function isInside(instant: Date, range: { start: Date; end: Date }): boolean {
	return instant >= range.start && instant < range.end;
}

describe('dashboardFixtureInstants', () => {
	it('places recent demand inside 7 days and the older rollup inside 30 but outside 7', () => {
		const now = new Date('2026-12-14T06:35:00.000Z');
		const instants = dashboardFixtureInstants(now);
		const seven = window(now, 7);
		const thirty = window(now, 30);
		const ninety = window(now, 90);

		expect(instants.demandOccurredAt.toISOString()).toBe(instants.recentHour.toISOString());
		expect(isInside(instants.recentHour, seven)).toBe(true);
		expect(isInside(instants.previousRecentHour, seven)).toBe(true);
		expect(isInside(instants.olderHour, seven)).toBe(false);
		expect(isInside(instants.olderHour, thirty)).toBe(true);
		expect(isInside(instants.recentHour, thirty)).toBe(true);
		expect(isInside(instants.olderHour, ninety)).toBe(true);
	});
});
