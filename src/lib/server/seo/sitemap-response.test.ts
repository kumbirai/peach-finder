import { describe, expect, it, vi } from 'vitest';
import { buildPublicSitemapXml } from './sitemap-response';
import type { Database } from '$lib/server/db';
import { asId } from '$lib/server/shared/ids';
import * as discoverySearch from '$lib/server/modules/discovery-search';

describe('buildPublicSitemapXml', () => {
	it('includes static pages and provider profile URLs', async () => {
		vi.spyOn(discoverySearch, 'listPublicSitemapProfileEntries').mockResolvedValue([
			{
				providerProfileId: asId<'ProviderProfileId'>('01900000-0000-7000-8000-000000000101'),
				updatedAt: new Date('2026-12-01T00:00:00.000Z')
			}
		]);
		vi.spyOn(discoverySearch, 'listAreaSlugsWithPublicListings').mockResolvedValue([
			{ slug: 'rosebank', updatedAt: new Date('2026-11-15T00:00:00.000Z') }
		]);

		const xml = await buildPublicSitemapXml({} as Database, 'https://peach.example');
		expect(xml).toContain('<loc>https://peach.example/massage-therapists/rosebank</loc>');
		expect(xml).toContain('<loc>https://peach.example/</loc>');
		expect(xml).toContain('<loc>https://peach.example/terms</loc>');
		expect(xml).toContain(
			'<loc>https://peach.example/provider/01900000-0000-7000-8000-000000000101</loc>'
		);
		expect(xml).toContain('<lastmod>2026-12-01</lastmod>');

		vi.restoreAllMocks();
	});
});
