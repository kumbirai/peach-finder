import { areaLandingSearchHref } from './area-search-url';
import { readDiscoverySearchParams } from '$lib/search-url';

/**
 * When the homepage URL carries `area=`, send traffic to the canonical area landing path,
 * preserving any filter query params on the landing URL.
 */
export function homeAreaDiscoveryRedirect(url: URL): string | null {
	const area = url.searchParams.get('area')?.trim();
	if (!area) return null;

	if (url.searchParams.get('near') === '0') return null;

	const state = readDiscoverySearchParams(url);
	const cursor = url.searchParams.get('cursor');
	const limitRaw = url.searchParams.get('limit');
	const limit =
		limitRaw == null || limitRaw.trim() === '' ? null : Number.parseInt(limitRaw, 10);

	return areaLandingSearchHref(
		area,
		{ ...state, areaSlug: null, near: false, nearDisabled: false },
		{
			cursor,
			limit: limit != null && Number.isFinite(limit) ? limit : null
		}
	);
}

/** @deprecated Use homeAreaDiscoveryRedirect */
export function bareHomeAreaSlugForRedirect(url: URL): string | null {
	const target = homeAreaDiscoveryRedirect(url);
	if (!target) return null;
	const area = url.searchParams.get('area')?.trim();
	if (!target.includes('?')) return area ?? null;
	return area ?? null;
}