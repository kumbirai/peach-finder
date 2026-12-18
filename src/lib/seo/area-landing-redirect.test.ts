import { describe, expect, it } from 'vitest';
import { homeAreaDiscoveryRedirect } from './area-landing-redirect';

describe('homeAreaDiscoveryRedirect', () => {
	it('redirects bare area queries to the area landing path', () => {
		const target = homeAreaDiscoveryRedirect(
			new URL('https://pf.local/?area=rosebank&near=1')
		);
		expect(target).toBe('/massage-therapists/rosebank');
	});

	it('preserves filters and pagination on the landing URL', () => {
		const target = homeAreaDiscoveryRedirect(
			new URL('https://pf.local/?area=sandton&verified=1&limit=2&near=1')
		);
		expect(target).toBe('/massage-therapists/sandton?verified=1&limit=2');
	});

	it('does not redirect when the seeker explicitly cleared proximity', () => {
		expect(
			homeAreaDiscoveryRedirect(new URL('https://pf.local/?area=rosebank&near=0&verified=1'))
		).toBeNull();
	});
});