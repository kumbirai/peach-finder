import { describe, expect, it } from 'vitest';
import { reportsQueueClearHref, reportsQueuePageHref } from './queue-href';

describe('reportsQueuePageHref', () => {
	it('omits the default sort and page 1', () => {
		expect(reportsQueuePageHref({ reason: null, sort: 'oldest', search: '' }, 1)).toBe(
			'/admin/reports'
		);
		expect(reportsQueuePageHref({ reason: 'spam_scam', sort: 'oldest', search: '' }, 1)).toBe(
			'/admin/reports?reason=spam_scam'
		);
	});

	it('keeps a later page, a non-default sort, and a search that contains a space', () => {
		expect(
			reportsQueuePageHref({ reason: 'spam_scam', sort: 'severity', search: 'Amara T.' }, 2)
		).toBe('/admin/reports?reason=spam_scam&sort=severity&q=Amara+T.&page=2');
	});

	it('clears reason and search while keeping a non-default sort', () => {
		expect(reportsQueueClearHref('newest')).toBe('/admin/reports?sort=newest');
		expect(reportsQueueClearHref('oldest')).toBe('/admin/reports');
	});
});
