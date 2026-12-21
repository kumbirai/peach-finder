import { describe, expect, it } from 'vitest';
import { areaLandingPath } from './site';
import { buildAreaLandingDescription, buildAreaLandingTitle } from './area-landing-meta';
import { homeAreaDiscoveryRedirect } from './area-landing-redirect';

describe('area landing SEO helpers', () => {
	it('buildAreaLandingTitle includes area and site name', () => {
		expect(buildAreaLandingTitle('Rosebank')).toContain('Rosebank');
		expect(buildAreaLandingTitle('Rosebank')).toContain('Peach Finder');
	});

	it('buildAreaLandingDescription mentions availability and messaging', () => {
		const description = buildAreaLandingDescription('Sandton');
		expect(description).toContain('Sandton');
		expect(description.toLowerCase()).toContain('available now');
	});

	it('areaLandingPath encodes slug segments', () => {
		expect(areaLandingPath('cape-town')).toBe('/massage-therapists/cape-town');
	});

	it('homeAreaDiscoveryRedirect maps bare and filtered homepage area URLs', () => {
		expect(homeAreaDiscoveryRedirect(new URL('http://x/?area=rosebank'))).toBe(
			'/massage-therapists/rosebank'
		);
		expect(homeAreaDiscoveryRedirect(new URL('http://x/?area=rosebank&verified=1'))).toBe(
			'/massage-therapists/rosebank?verified=1'
		);
	});

	it('homeAreaDiscoveryRedirect ignores near=0 opt-out', () => {
		expect(homeAreaDiscoveryRedirect(new URL('http://x/?area=rosebank&near=0'))).toBeNull();
	});
});
