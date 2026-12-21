import { STATIC_SITEMAP_PATHS } from '$lib/seo/site';
import { buildSitemapXml, type SitemapUrl } from '$lib/seo/sitemap-xml';
import type { Database } from '$lib/server/db';
import {
	listAreaSlugsWithPublicListings,
	listPublicSitemapProfileEntries
} from '$lib/server/modules/discovery-search';
import { areaLandingPath } from '$lib/seo/site';

export async function buildPublicSitemapXml(db: Database, origin: string): Promise<string> {
	const [profiles, areaSlugs] = await Promise.all([
		listPublicSitemapProfileEntries(db),
		listAreaSlugsWithPublicListings(db)
	]);
	const urls: SitemapUrl[] = [];

	for (const path of STATIC_SITEMAP_PATHS) {
		urls.push({ loc: new URL(path, origin).href });
	}

	for (const area of areaSlugs) {
		urls.push({
			loc: new URL(areaLandingPath(area.slug), origin).href,
			lastmod: area.updatedAt
		});
	}

	for (const profile of profiles) {
		urls.push({
			loc: new URL(`/provider/${profile.providerProfileId}`, origin).href,
			lastmod: profile.updatedAt
		});
	}

	return buildSitemapXml(urls);
}
