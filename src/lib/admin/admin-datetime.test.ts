import { describe, expect, it } from 'vitest';
import { formatAdminDate, formatAdminDateTime } from './admin-datetime';

describe('formatAdminDateTime', () => {
	it('renders South African local time with the zone name', () => {
		expect(formatAdminDateTime('2026-12-16T13:20:00.000Z')).toBe('16 Dec 2026, 15:20 SAST');
		expect(formatAdminDate('2026-09-03T08:00:00.000Z')).toBe('3 Sep 2026');
	});

	it('does not invent a date for an unreadable value', () => {
		expect(formatAdminDateTime('not-a-date')).toBe('Unknown time');
		expect(formatAdminDate('not-a-date')).toBe('Unknown date');
	});
});
