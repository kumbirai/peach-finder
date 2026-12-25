import { describe, expect, it } from 'vitest';
import { fakePaymentsAllowed } from './fake-mode';

describe('fakePaymentsAllowed', () => {
	it('never allows payment fakes in a production build', () => {
		expect(fakePaymentsAllowed({ NODE_ENV: 'production', ALLOW_DEV_HELPERS: '1' })).toBe(false);
	});

	it('allows them in development and tests', () => {
		expect(fakePaymentsAllowed({ NODE_ENV: 'development' })).toBe(true);
		expect(fakePaymentsAllowed({ NODE_ENV: 'test' })).toBe(true);
	});
});
