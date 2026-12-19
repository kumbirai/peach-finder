import type { AppliedIntent } from '$lib/types/discovery';

/**
 * The seeker's own words for a natural-language search that was parsed into filters. Shown back in
 * the search box and recent searches so the query is never rewritten under them (M-12), and tells
 * search that `q` is only the unparsed residue, used for ranking (B-01).
 */
export const ENTERED_QUERY_PARAM = 'entered';
/** Opens the manual area picker on the homepage discovery stack (PF-01). */
export const PICK_AREA_PARAM = 'pickArea';
const MAX_ENTERED_QUERY_LENGTH = 200;

export function readDiscoverySearchParams(url: URL): SearchUrlState {
	const q = url.searchParams.get('q') ?? '';
	const verified = url.searchParams.get('verified') === '1';
	const available = url.searchParams.get('available') === '1';
	const langs = url.searchParams.getAll('lang');
	const tags = url.searchParams.getAll('tag');
	const minRating = parseOptionalFiniteNumber(url.searchParams.get('minRating'));
	const minReviews = parseOptionalFiniteNumber(url.searchParams.get('minReviews'));
	const priceMin = parseOptionalFiniteNumber(url.searchParams.get('priceMin'));
	const priceMax = parseOptionalFiniteNumber(url.searchParams.get('priceMax'));
	const proximity = url.searchParams.get('near');
	const lat = parseOptionalCoord(url.searchParams.get('lat'), 90);
	const lng = parseOptionalCoord(url.searchParams.get('lng'));
	const areaSlug = url.searchParams.get('area')?.trim() || null;
	return {
		q,
		verified,
		available,
		langs,
		tags,
		minRating,
		minReviews,
		priceMin,
		priceMax,
		near: proximity === '1',
		nearDisabled: proximity === '0',
		lat,
		lng,
		areaSlug,
		enteredQuery: readEnteredQuery(url.searchParams)
	};
}

export function readEnteredQuery(params: URLSearchParams): string | null {
	const entered = params.get(ENTERED_QUERY_PARAM)?.trim();
	return entered ? entered.slice(0, MAX_ENTERED_QUERY_LENGTH) : null;
}

export type SearchUrlState = {
	q: string;
	verified: boolean;
	available: boolean;
	langs: string[];
	tags: string[];
	minRating: number | null;
	minReviews: number | null;
	priceMin: number | null;
	priceMax: number | null;
	near: boolean;
	nearDisabled?: boolean;
	lat: number | null;
	lng: number | null;
	areaSlug: string | null;
	enteredQuery?: string | null;
};

export function parseOptionalCoord(raw: string | null, maxMagnitude = 180): number | null {
	const value = parseOptionalFiniteNumber(raw);
	if (value == null) return null;
	if (Math.abs(value) > maxMagnitude) return null;
	return value;
}

export function parseOptionalFiniteNumber(raw: string | null): number | null {
	if (!raw?.trim()) return null;
	const value = Number(raw);
	return Number.isFinite(value) ? value : null;
}

export function structuredQueryToParams(state: SearchUrlState): URLSearchParams {
	const params = new URLSearchParams();
	if (state.q) params.set('q', state.q);
	if (state.verified) params.set('verified', '1');
	if (state.available) params.set('available', '1');
	for (const lang of state.langs) params.append('lang', lang);
	for (const tag of state.tags) params.append('tag', tag);
	if (state.minRating != null) params.set('minRating', String(state.minRating));
	if (state.minReviews != null) params.set('minReviews', String(state.minReviews));
	if (state.priceMin != null) params.set('priceMin', String(state.priceMin));
	if (state.priceMax != null) params.set('priceMax', String(state.priceMax));
	if (state.near) params.set('near', '1');
	else if (state.nearDisabled) params.set('near', '0');
	// Device coordinates stay off bookmarkable and recent-search URLs (PF-38).
	if (state.areaSlug) params.set('area', state.areaSlug);
	if (state.enteredQuery) params.set(ENTERED_QUERY_PARAM, state.enteredQuery);
	return params;
}

export function removeIntentFromState(state: SearchUrlState, intentKey: string): SearchUrlState {
	const next = {
		...state,
		langs: [...state.langs],
		tags: [...state.tags],
		// The typed text no longer describes the search once one of its parts is removed.
		enteredQuery: null
	};
	if (intentKey.startsWith('area:')) return removeIntentFromState(state, 'near');
	switch (intentKey) {
		case 'verified':
			next.verified = false;
			break;
		case 'available':
			next.available = false;
			break;
		case 'near':
			next.near = false;
			next.nearDisabled = true;
			next.lat = null;
			next.lng = null;
			next.areaSlug = null;
			break;
		case 'highlyRated':
		case 'rating':
			next.minRating = null;
			next.minReviews = null;
			break;
		default:
			if (intentKey.startsWith('priceMax:')) {
				const cents = Number(intentKey.slice(9));
				if (next.priceMax === cents) next.priceMax = null;
			} else if (intentKey.startsWith('priceMin:')) {
				const cents = Number(intentKey.slice(9));
				if (next.priceMin === cents) next.priceMin = null;
			} else if (intentKey.startsWith('lang:')) {
				const code = intentKey.slice(5);
				next.langs = next.langs.filter((lang) => lang !== code);
			} else if (intentKey.startsWith('tag:')) {
				const id = intentKey.slice(4);
				next.tags = next.tags.filter((tag) => tag !== id);
			}
			break;
	}
	return next;
}

export function homepageSearchHref(state: SearchUrlState): string {
	const params = structuredQueryToParams(state);
	const qs = params.toString();
	return qs ? `/?${qs}` : '/';
}

/** Clear proximity anchor only — preserves entered natural-language text and other filters (PF-01). */
export function clearProximityFromState(state: SearchUrlState): SearchUrlState {
	return {
		...state,
		near: false,
		nearDisabled: true,
		lat: null,
		lng: null,
		areaSlug: null
	};
}

/** Keep filters and query text; clear only proximity/area and invite choosing a new area (PF-01). */
export function searchAnotherAreaHref(state: SearchUrlState): string {
	const params = structuredQueryToParams(clearProximityFromState(state));
	params.set(PICK_AREA_PARAM, '1');
	const qs = params.toString();
	return `/?${qs}#discovery-search`;
}

/** Leave proximity browsing on the homepage so bookmarked filter URLs stay stable. */
export function clearProximitySearchHref(state: SearchUrlState): string {
	return homepageSearchHref(removeIntentFromState(state, 'near'));
}

export function hasResultFilters(state: SearchUrlState): boolean {
	return (
		state.verified ||
		state.available ||
		state.langs.length > 0 ||
		state.tags.length > 0 ||
		state.minRating != null ||
		state.minReviews != null ||
		state.priceMin != null ||
		state.priceMax != null
	);
}

export function hasStructuredFilters(state: SearchUrlState): boolean {
	return (
		hasResultFilters(state) ||
		state.near ||
		state.lat != null ||
		state.lng != null ||
		state.areaSlug != null
	);
}

export function hasQueryDerivedIntents(intents: AppliedIntent[]): boolean {
	return intents.some((intent) => intent.source === 'query');
}
