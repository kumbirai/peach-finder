import { describe, expect, it } from 'vitest';
import { isGuardedAppUrl } from './live-route-guard';

const base = 'http://127.0.0.1:4177';

describe('isGuardedAppUrl', () => {
	it('guards same-origin API and admin routes', () => {
		expect(isGuardedAppUrl(`${base}/api/discovery/search`, base)).toBe(true);
		expect(isGuardedAppUrl(`${base}/admin/login`, base)).toBe(true);
	});

	it('guards primary app surfaces on the playwright origin', () => {
		expect(isGuardedAppUrl(`${base}/`, base)).toBe(true);
		expect(isGuardedAppUrl(`${base}/provider/dashboard`, base)).toBe(true);
		expect(isGuardedAppUrl(`${base}/messages`, base)).toBe(true);
	});

	it('ignores foreign origins and unrelated paths', () => {
		expect(isGuardedAppUrl('https://evil.example/api/discovery/search', base)).toBe(false);
		expect(isGuardedAppUrl(`${base}/contact`, base)).toBe(false);
		expect(isGuardedAppUrl('not-a-url', base)).toBe(false);
	});

	it('treats localhost without baseURL as guarded for local API paths', () => {
		expect(isGuardedAppUrl('http://127.0.0.1:5173/api/dev/otp-code', undefined)).toBe(true);
		expect(isGuardedAppUrl('http://example.com/api/foo', undefined)).toBe(false);
	});
});
