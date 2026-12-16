import { redirect } from '@sveltejs/kit';
import {
	ENTERED_QUERY_PARAM,
	parseOptionalCoord,
	parseOptionalFiniteNumber,
	readEnteredQuery,
	removeIntentFromState,
	type SearchUrlState
} from '$lib/search-url';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import {
	runSearch,
	parseQuery,
	resolveDeviceSearchArea,
	type SearchResult
} from '$lib/server/modules/discovery-search';
import { DISCOVERY_CACHE_CONTROL } from '$lib/server/modules/discovery-search/discovery-cache';
import {
	getActiveLexiconForSearch,
	getConfig,
	listActiveSearchAreas
} from '$lib/server/modules/platform-configuration';
import {
	captureAppearance,
	captureFilterUsage,
	deriveViewerKey,
	ANON_COOKIE
} from '$lib/server/modules/provider-analytics';
import { startMessageJourney } from '$lib/server/shared/journey-metrics';
import { asId } from '$lib/server/shared/ids';

export const _requiredRole: Role = 'anonymous';

type Lexicon = Awaited<ReturnType<typeof getActiveLexiconForSearch>>;
type SearchAreas = Awaited<ReturnType<typeof listActiveSearchAreas>>;

/** Most filters dropped automatically before falling back to the empty state (B-01). */
const MAX_AUTO_RELAXATIONS = 2;
/** Near-miss cards offered under an empty state (M-13). */
const ALTERNATIVES_LIMIT = 3;

function readSearchParams(url: URL): SearchUrlState {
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

/**
 * Rewrites a typed query whose words map to filters ("swedish in sandton under R700") into
 * explicit filter params, keeping the seeker's own words in `entered` and any unparsed words in
 * `q`, where they only influence ranking.
 */
function canonicalizeNaturalLanguageQuery(
	url: URL,
	search: SearchUrlState,
	lexicon: Lexicon,
	areas: SearchAreas
): string | null {
	const { q } = search;
	if (!q) return null;

	const sq = parseQuery(
		q,
		lexicon as never,
		{},
		{
			highlyRatedMinAverage: getConfig('provider-reviews.highly_rated_min_average'),
			highlyRatedMinReviews: getConfig('provider-reviews.highly_rated_min_reviews')
		},
		areas
	);
	if (!sq.appliedIntents.some((intent) => intent.source === 'query')) return null;

	const params = new URLSearchParams(url.searchParams);
	params.delete('q');
	params.delete('cursor');
	params.set(ENTERED_QUERY_PARAM, search.enteredQuery ?? q.trim());
	if (sq.freeText) params.set('q', sq.freeText);
	if (sq.availableNow) params.set('available', '1');
	if (sq.verified) params.set('verified', '1');
	for (const lang of sq.languageCodes) {
		if (!search.langs.includes(lang)) params.append('lang', lang);
	}
	for (const tag of sq.serviceTagIds) {
		if (!search.tags.includes(tag)) params.append('tag', tag);
	}
	if (sq.minRating != null) {
		params.set('minRating', String(sq.minRating));
		if (sq.minRatingCount > 1) params.set('minReviews', String(sq.minRatingCount));
	}
	if (sq.priceMin != null) params.set('priceMin', String(sq.priceMin));
	if (sq.priceMax != null) params.set('priceMax', String(sq.priceMax));
	if (sq.areaSlug) params.set('area', sq.areaSlug);
	if (sq.nearMe || sq.areaSlug) params.set('near', '1');
	return `/?${params.toString()}`;
}

type SearchRun = {
	state: SearchUrlState;
	result: SearchResult;
	/** Filters removed automatically because the typed search had no exact match. */
	relaxedLabels: string[];
};

export async function load({ url, locals, setHeaders, cookies }) {
	setHeaders({ 'cache-control': DISCOVERY_CACHE_CONTROL });
	startMessageJourney(cookies, new Date());
	const db = getDb();
	const search = readSearchParams(url);
	const { lat: deviceLat, lng: deviceLng } = search;
	if (deviceLat != null && deviceLng != null) {
		const nearest = await resolveDeviceSearchArea(db, deviceLat, deviceLng);
		const params = new URLSearchParams(url.searchParams);
		params.delete('lat');
		params.delete('lng');
		params.delete('cursor');
		params.set('near', '1');
		if (nearest) params.set('area', nearest.slug);
		redirect(302, `/?${params.toString()}`);
	}

	const [lexicon, areas] = await Promise.all([
		getActiveLexiconForSearch(db),
		listActiveSearchAreas(db)
	]);
	const canonical = canonicalizeNaturalLanguageQuery(url, search, lexicon, areas);
	if (canonical) redirect(302, canonical);

	const cursor = url.searchParams.get('cursor');
	const rawLimit = url.searchParams.get('limit');
	const requestedLimit = rawLimit == null || rawLimit.trim() === '' ? Number.NaN : Number(rawLimit);
	const limit = Number.isFinite(requestedLimit)
		? Math.min(Math.max(Math.trunc(requestedLimit), 1), 20)
		: null;

	const searchWith = (state: SearchUrlState, pageSize = limit) =>
		runSearch(
			db,
			{
				q: state.q,
				verified: state.verified,
				available: state.available,
				lang: state.langs,
				tag: state.tags,
				...(state.minRating != null ? { minRating: state.minRating } : {}),
				...(state.minReviews != null ? { minReviews: state.minReviews } : {}),
				...(state.priceMin != null ? { priceMin: state.priceMin } : {}),
				...(state.priceMax != null ? { priceMax: state.priceMax } : {}),
				...(state.near ? { near: true } : {}),
				...(state.lat != null ? { lat: state.lat } : {}),
				...(state.lng != null ? { lng: state.lng } : {}),
				...(state.areaSlug ? { areaSlug: state.areaSlug } : {}),
				...(cursor ? { cursor } : {}),
				...(pageSize != null ? { limit: pageSize } : {}),
				...(state.enteredQuery ? { freeTextMode: 'rank' as const } : {}),
				lexicon,
				areas
			},
			locals.auth
		);

	const exact = await searchWith(search);
	const run: SearchRun = { state: search, result: exact, relaxedLabels: [] };
	// A typed search that parsed into filters relaxes itself, one filter at a time and in the
	// documented priority order, instead of opening on an empty page. `near` only orders results,
	// so dropping it cannot produce matches.
	while (
		!cursor &&
		search.enteredQuery &&
		run.result.cards.length === 0 &&
		run.result.relaxation &&
		run.result.relaxation.intentKey !== 'near' &&
		run.relaxedLabels.length < MAX_AUTO_RELAXATIONS
	) {
		const { intentKey, filterLabel } = run.result.relaxation;
		const relaxedState = {
			...removeIntentFromState(run.state, intentKey),
			enteredQuery: run.state.enteredQuery ?? null
		};
		run.relaxedLabels.push(filterLabel);
		run.state = relaxedState;
		run.result = await searchWith(relaxedState);
	}
	if (run.result.cards.length === 0 && run.relaxedLabels.length > 0) {
		// Relaxing did not help: show the seeker's exact search with its one-tap suggestion.
		run.state = search;
		run.result = exact;
		run.relaxedLabels = [];
	}
	const { result, state } = run;
	const nearMiss =
		!cursor && result.cards.length === 0 && result.relaxation?.intentKey !== 'near'
			? result.relaxation
			: null;
	const alternatives = nearMiss
		? {
				withoutLabel: nearMiss.filterLabel,
				cards: (
					await searchWith(removeIntentFromState(state, nearMiss.intentKey), ALTERNATIVES_LIMIT)
				).cards
			}
		: null;

	const now = new Date();
	const viewerKey = deriveViewerKey(locals.auth, cookies.get(ANON_COOKIE), now);
	const providerIds = [...result.cards, ...(alternatives?.cards ?? [])].map((card) =>
		asId<'ProviderProfileId'>(card.providerProfileId)
	);
	void captureAppearance(db, providerIds, viewerKey, now);
	if (!cursor && state.tags.length > 0) {
		void captureFilterUsage(db, state.tags, now);
	}

	return {
		cards: result.cards,
		nextCursor: result.nextCursor,
		totalCount: result.totalCount,
		continuationPage: Boolean(cursor),
		appliedIntents: result.appliedIntents,
		proximityLabel: result.proximityLabel,
		localRadiusKm: result.localRadiusKm,
		pageLimit: limit,
		relaxation: result.relaxation,
		relaxedLabels: run.relaxedLabels,
		alternatives: alternatives && alternatives.cards.length > 0 ? alternatives : null,
		enteredQuery: state.enteredQuery ?? null,
		q: state.q,
		verified: state.verified,
		available: state.available,
		langs: state.langs,
		tags: state.tags,
		minRating: state.minRating,
		minReviews: state.minReviews,
		priceMin: state.priceMin,
		priceMax: state.priceMax,
		near: state.near,
		nearDisabled: state.nearDisabled ?? false,
		lat: state.lat,
		lng: state.lng,
		areaSlug: state.areaSlug
	};
}
