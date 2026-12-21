import { describe, expect, it } from 'vitest';
import {
	displayNameInitials,
	formatOnlineStatus,
	formatPhoneContactExplanation,
	formatPhoneForDisplay,
	formatRatingLabel,
	formatResponseTime,
	formatReviewDate,
	reviewerInitialName
} from './profile-display';

describe('profile-display', () => {
	it('formats South African numbers for reading without changing the dial value', () => {
		expect(formatPhoneForDisplay('+27821234001')).toBe('+27 82 123 4001');
		expect(formatPhoneForDisplay('082 123 4001')).toBe('+27 82 123 4001');
		expect(formatPhoneForDisplay('+441234567890')).toBe('+441234567890');
	});

	it('formats phone contact explanations by audience', () => {
		expect(formatPhoneContactExplanation('Amara', 'all_visitors')).toContain(
			'people browsing Peach Finder'
		);
		expect(formatPhoneContactExplanation('Amara', 'signed_in_seekers')).toContain(
			'signed-in Peach Finder accounts'
		);
		expect(formatPhoneContactExplanation('Amara', 'signed_in_seekers')).toContain(
			'Visitors without an account'
		);
	});

	it('formats rating labels', () => {
		expect(formatRatingLabel({ state: 'new' })).toBe('New');
		expect(formatRatingLabel({ average: 4.9, count: 128 })).toBe('4.9 (128 reviews)');
	});

	it('formats online status buckets', () => {
		expect(formatOnlineStatus('online')).toBe('Online now');
		expect(formatOnlineStatus('today')).toBe('Active today');
		expect(formatOnlineStatus('this_week')).toBe('Active this week');
		expect(formatOnlineStatus('a_while_ago')).toBe('Active a while ago');
		expect(formatOnlineStatus(null)).toBeNull();
	});

	it('formats response time buckets', () => {
		expect(formatResponseTime('within_30_min')).toBe('Usually responds within 30 minutes');
		expect(formatResponseTime('within_a_few_hours')).toBe('Usually responds within a few hours');
		expect(formatResponseTime(null)).toBeNull();
	});

	it('formats review dates as month and year only', () => {
		expect(formatReviewDate('2026-08-15T12:00:00Z')).toMatch(/August 2026/);
	});

	it('abbreviates reviewer names for privacy', () => {
		expect(reviewerInitialName('Naledi Mokoena')).toBe('Naledi M.');
	});
});

describe('displayNameInitials', () => {
	it.each([
		['Amara T.', 'AT'],
		['Dr. Thabo Nkosi', 'TN'],
		['Mary-Jane', 'M'],
		['  naledi  ', 'N'],
		['Prof Zanele van der Merwe', 'ZM'],
		['Élise Botha', 'ÉB'],
		['Dr.', '?'],
		['', '?']
	])('%s → %s', (name, expected) => {
		expect(displayNameInitials(name)).toBe(expected);
	});
});
