import { describe, expect, it } from 'vitest';
import { historySummaryLabel } from './report-history-summary';

describe('historySummaryLabel', () => {
	it('counts open reports so the summary matches the evidence list', () => {
		expect(historySummaryLabel([])).toBe('No earlier reports');
		expect(historySummaryLabel(['open'])).toBe('Earlier reports: 1 open');
		expect(historySummaryLabel(['acted', 'acted', 'dismissed', 'open'])).toBe(
			'Earlier reports: 1 open, 2 acted on, 1 dismissed'
		);
	});
});
