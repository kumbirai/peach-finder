import {
	ENTERED_QUERY_PARAM,
	readDiscoverySearchParams,
	removeIntentFromState,
	type SearchUrlState
} from '../../../../search-url';
import type { Database } from '../../../db';
import type { AuthContext } from '../../../shared/auth-context';
import {
	getActiveLexiconForSearch,
	getConfig,
	listActiveSearchAreas
} from '../../platform-configuration';
import { parseQuery } from '../domain/parse-query';
import { runSearch, type SearchResult } from './search';

const MAX_AUTO_RELAXATIONS = 2;
const ALTERNATIVES_LIMIT = 3;

type Lexicon = Awaited<ReturnType<typeof getActiveLexiconForSearch>>;
type SearchAreas = Awaited<ReturnType<typeof listActiveSearchAreas>>;

export type DiscoveryRouteSearchResult = {
	cards: SearchResult['cards'];
	nextCursor: string | null;
	totalCount: number;
	localMatchCount: number | null;
	availableTotalCount: number | null;
	appliedIntents: SearchResult['appliedIntents'];
	proximityLabel: string | null;
	localRadiusKm: number;
	relaxation: SearchResult['relaxation'];
	relaxedLabels: string[];
	alternatives: { withoutLabel: string; cards: SearchResult['cards'] } | null;
	state: SearchUrlState;
};

function withFixedArea(state: SearchUrlState, fixedAreaSlug: string): SearchUrlState {
	return {
		...state,
		areaSlug: fixedAreaSlug,
		near: true,
		nearDisabled: false,
		lat: null,
		lng: null
	};
}

export function canonicalizeNaturalLanguageDiscoveryUrl(
	url: URL,
	search: SearchUrlState,
	lexicon: Lexicon,
	areas: SearchAreas,
	formatPath: (params: URLSearchParams) => string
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
	return formatPath(params);
}

export async function runDiscoveryRouteSearch(
	db: Database,
	input: {
		url: URL;
		auth: AuthContext;
		lexicon: Lexicon;
		areas: SearchAreas;
		fixedAreaSlug?: string;
	}
): Promise<DiscoveryRouteSearchResult> {
	const cursor = input.url.searchParams.get('cursor');
	const rawLimit = input.url.searchParams.get('limit');
	const requestedLimit = rawLimit == null || rawLimit.trim() === '' ? Number.NaN : Number(rawLimit);
	const limit = Number.isFinite(requestedLimit)
		? Math.min(Math.max(Math.trunc(requestedLimit), 1), 20)
		: null;

	let search = readDiscoverySearchParams(input.url);
	if (input.fixedAreaSlug) {
		search = withFixedArea(search, input.fixedAreaSlug);
	}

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
				lexicon: input.lexicon,
				areas: input.areas
			},
			input.auth
		);

	const exact = await searchWith(search);
	const run = { state: search, result: exact, relaxedLabels: [] as string[] };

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

	return {
		cards: result.cards,
		nextCursor: result.nextCursor,
		totalCount: result.totalCount,
		localMatchCount: result.localMatchCount,
		availableTotalCount: result.availableTotalCount,
		appliedIntents: result.appliedIntents,
		proximityLabel: result.proximityLabel,
		localRadiusKm: result.localRadiusKm,
		relaxation: result.relaxation,
		relaxedLabels: run.relaxedLabels,
		alternatives: alternatives && alternatives.cards.length > 0 ? alternatives : null,
		state
	};
}