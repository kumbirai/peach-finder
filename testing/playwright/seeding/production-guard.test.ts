import { describe, expect, it } from 'vitest';
import { isProductionHostname, isProductionUrl, productionTargetReason } from './production-guard';

describe('peach-finder seeding production guard', () => {
	it('allows localhost and loopback', () => {
		expect(isProductionHostname('localhost')).toBe(false);
		expect(isProductionUrl('http://127.0.0.1:5173')).toBe(false);
	});

	it('blocks the registered production apex host', () => {
		expect(isProductionHostname('peach-finder.com')).toBe(true);
		expect(isProductionHostname('www.peach-finder.com')).toBe(true);
		expect(isProductionUrl('https://peach-finder.com')).toBe(true);
		expect(isProductionHostname('peachfinder.com')).toBe(false);
		expect(isProductionUrl('https://app.peachfinder.com')).toBe(false);
	});

	it('allows labelled non-prod subdomains', () => {
		expect(isProductionHostname('staging.peach-finder.com')).toBe(false);
		expect(isProductionHostname('dev.peach-finder.com')).toBe(false);
		expect(isProductionHostname('local.peach-finder.com')).toBe(false);
	});

	it('reports the first production env URL', () => {
		expect(
			productionTargetReason({ E2E_BASE_URL: 'https://peach-finder.com', PUBLIC_APP_ORIGIN: '' })
		).toMatch(/E2E_BASE_URL/);
		expect(productionTargetReason({ E2E_BASE_URL: 'http://127.0.0.1:5173' })).toBeNull();
	});
});
