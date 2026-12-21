import { describe, expect, it } from 'vitest';
import { reportsQueueWithoutActHref } from './queue-href';

describe('reportsQueueWithoutActHref (PF-16)', () => {
	it('drops the act picker without losing filters', () => {
		expect(
			reportsQueueWithoutActHref({ reason: 'spam', sort: 'newest', search: 'jordan' }, 2)
		).toBe('/admin/reports?reason=spam&sort=newest&q=jordan&page=2');
	});
});
