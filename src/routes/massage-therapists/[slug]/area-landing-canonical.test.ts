import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('area landing page SEO load', () => {
	it('builds canonical URLs from PUBLIC_APP_ORIGIN and area path', () => {
		const serverPath = fileURLToPath(new URL('./+page.server.ts', import.meta.url));
		const serverSource = readFileSync(serverPath, 'utf8');
		expect(serverSource).toContain('resolveAreaLandingCanonical(origin, slug, url, state)');
		expect(serverSource).toContain('publicAppOrigin()');
		expect(serverSource).toContain('resolveAreaLandingCanonical');
		expect(serverSource).toContain('buildAreaLandingJsonLdGraph');
		expect(serverSource).toContain('resolveAreaLandingIntro');
		expect(serverSource).toContain('resolveAreaLandingFaqs');
		expect(serverSource).toContain('runDiscoveryRouteSearch');

		const pagePath = fileURLToPath(new URL('./+page.svelte', import.meta.url));
		const pageSource = readFileSync(pagePath, 'utf8');
		expect(pageSource).toContain('<link rel="canonical" href={data.canonical} />');
		expect(pageSource).toContain('robotsNoindex');
		expect(pageSource).toContain('DiscoverResults');
		expect(pageSource).toContain('AreaLandingFaq');
		expect(pageSource).toContain('{data.intro}');
	});
});
