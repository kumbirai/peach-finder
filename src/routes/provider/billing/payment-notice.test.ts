import { describe, expect, it } from 'vitest';
import { noticeForProgress } from './payment-notice';

describe('noticeForProgress', () => {
	it('announces a republish when an unpublished listing is paid', () => {
		expect(noticeForProgress({ outcome: 'paid' }, { wasUnpublished: true })).toBe('republish');
		expect(noticeForProgress({ outcome: 'paid' }, { wasUnpublished: false })).toBe('paid');
	});

	it.each(['credited', 'partial', 'pending', 'declined'] as const)(
		'passes %s through',
		(outcome) => {
			expect(noticeForProgress({ outcome }, { wasUnpublished: true })).toBe(outcome);
		}
	);
});
