import { describe, expect, it } from 'vitest';
import { adminCacheHeaders } from './admin-cache';

describe('adminCacheHeaders', () => {
	it('marks every admin route no-store', () => {
		expect(adminCacheHeaders('/admin')).toEqual({
			'cache-control': 'no-store',
			pragma: 'no-cache'
		});
		expect(adminCacheHeaders('/admin/accounts')).toMatchObject({ 'cache-control': 'no-store' });
		expect(adminCacheHeaders('/admin/api/audit')).toMatchObject({ pragma: 'no-cache' });
	});

	it('leaves public pages alone', () => {
		expect(adminCacheHeaders('/')).toBeNull();
		expect(adminCacheHeaders('/provider/dashboard')).toBeNull();
	});
});
