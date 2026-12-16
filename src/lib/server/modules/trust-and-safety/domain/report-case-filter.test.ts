import { describe, expect, it } from 'vitest';
import { keepReportCasesForReason } from './report-case-filter';

describe('keepReportCasesForReason', () => {
	const profile = {
		targetId: 'profile',
		members: [{ reason: 'spam_scam' }, { reason: 'harassment' }, { reason: 'safety_concern' }]
	};
	const thread = {
		targetId: 'thread',
		members: [{ reason: 'harassment' }]
	};

	it('keeps every open sibling when one report matches the reason', () => {
		const kept = keepReportCasesForReason([profile, thread], 'spam_scam');
		expect(kept).toEqual([profile]);
		expect(kept[0]).toBe(profile);
		expect(kept[0]?.members).toHaveLength(3);
	});

	it('drops a case that has none of the selected reason', () => {
		expect(keepReportCasesForReason([profile, thread], 'other')).toEqual([]);
	});

	it('returns every case when no reason is selected', () => {
		expect(keepReportCasesForReason([profile, thread], null)).toEqual([profile, thread]);
	});
});
