import { describe, expect, it } from 'vitest';
import { reportCaseSeverity } from './report-case-severity';

describe('reportCaseSeverity', () => {
	it('ranks many serious reports above one mild report of the same age', () => {
		const now = new Date('2026-12-16T12:00:00.000Z');
		const oldest = new Date('2026-09-03T08:00:00.000Z');
		const serious = reportCaseSeverity(['safety_concern', 'harassment', 'spam_scam'], oldest, now);
		const mild = reportCaseSeverity(['other'], oldest, now);
		expect(serious).toBeGreaterThan(mild);
	});
});
