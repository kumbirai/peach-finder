import { describe, expect, it } from 'vitest';
import {
	formatBillingDate,
	formatConversationTime,
	formatNotificationDateTime
} from './format-datetime';

describe('format-datetime', () => {
	const sample = new Date('2026-12-14T14:11:04.000Z');

	it('formats conversation times without seconds', () => {
		expect(formatConversationTime(sample)).toMatch(/\d{2}:\d{2}/);
		expect(formatConversationTime(sample)).not.toMatch(/:\d{2}:\d{2}/);
	});

	it('formats notification timestamps without seconds', () => {
		const text = formatNotificationDateTime(sample);
		expect(text).toContain('2026');
		expect(text).not.toMatch(/:11:04/);
	});

	it('formats billing dates as full calendar dates', () => {
		expect(formatBillingDate(sample)).toBe('14 December 2026');
	});
});
