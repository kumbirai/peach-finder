import { describe, expect, it } from 'vitest';
import { reportCaseKey } from './report-case-key';

const THREAD = '01900000-0000-7000-8000-000000000201';
const REVIEW = '01900000-0000-7000-8000-000000000301';
const A = '01900000-0000-7000-8000-00000000000a';
const B = '01900000-0000-7000-8000-00000000000b';

describe('reportCaseKey', () => {
	it('keeps reports by each participant of a thread in separate cases', () => {
		const byA = reportCaseKey({
			targetType: 'thread',
			targetId: THREAD,
			reporterId: A,
			metadata: {}
		});
		const byB = reportCaseKey({
			targetType: 'thread',
			targetId: THREAD,
			reporterId: B,
			metadata: {}
		});
		expect(byA).not.toBe(byB);
		expect(
			reportCaseKey({ targetType: 'thread', targetId: THREAD, reporterId: A, metadata: {} })
		).toBe(byA);
	});

	it('separates a review from the provider reply on it', () => {
		const review = reportCaseKey({
			targetType: 'review',
			targetId: REVIEW,
			reporterId: A,
			metadata: {}
		});
		const reply = reportCaseKey({
			targetType: 'review',
			targetId: REVIEW,
			reporterId: B,
			metadata: { part: 'reply' }
		});
		expect(review).not.toBe(reply);
		expect(
			reportCaseKey({ targetType: 'review', targetId: REVIEW, reporterId: B, metadata: null })
		).toBe(review);
	});

	it('groups profile and photo reports by target regardless of reporter', () => {
		const profile = '01900000-0000-7000-8000-000000000101';
		expect(
			reportCaseKey({ targetType: 'profile', targetId: profile, reporterId: A, metadata: {} })
		).toBe(
			reportCaseKey({ targetType: 'profile', targetId: profile, reporterId: B, metadata: {} })
		);
	});
});
