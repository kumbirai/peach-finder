import {
	hasResultFilters,
	structuredQueryToParams,
	type SearchUrlState
} from '$lib/search-url';
import { areaLandingPath } from './site';

/** Query string for an area landing (filters only — area and near live in the path). */
export function structuredQueryToAreaParams(state: SearchUrlState): URLSearchParams {
	const params = structuredQueryToParams(state);
	params.delete('area');
	params.delete('near');
	return params;
}

export function areaLandingSearchHref(
	slug: string,
	state: SearchUrlState,
	extra?: { cursor?: string | null; limit?: number | null }
): string {
	const params = structuredQueryToAreaParams(state);
	if (extra?.cursor) params.set('cursor', extra.cursor);
	if (extra?.limit != null) params.set('limit', String(extra.limit));
	const qs = params.toString();
	const path = areaLandingPath(slug);
	return qs ? `${path}?${qs}` : path;
}

export function areaLandingHasIndexedFilters(state: SearchUrlState): boolean {
	return (
		hasResultFilters(state) || Boolean(state.q.trim()) || Boolean(state.enteredQuery?.trim())
	);
}

export function resolveAreaLandingCanonical(
	origin: string,
	slug: string,
	url: URL,
	state: SearchUrlState
): { canonical: string; noindex: boolean } {
	const bare = new URL(areaLandingPath(slug), origin);
	const cursor = url.searchParams.get('cursor');
	const filtered = areaLandingHasIndexedFilters(state);

	if (filtered) {
		return { canonical: bare.href, noindex: true };
	}
	if (cursor) {
		bare.searchParams.set('cursor', cursor);
	}
	return { canonical: bare.href, noindex: false };
}