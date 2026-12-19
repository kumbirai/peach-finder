import { json, type RequestHandler } from '@sveltejs/kit';
import { parseOptionalCoord, parseOptionalFiniteNumber, readEnteredQuery } from '$lib/search-url';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { bucketSpec, consumeRateLimit } from '$lib/server/shared/rate-limit';
import { success, useCaseErrorToHttp } from '$lib/server/shared/api';
import { runSearch } from '$lib/server/modules/discovery-search';
import { DISCOVERY_CACHE_CONTROL } from '$lib/server/modules/discovery-search/discovery-cache';
import {
	captureAppearance,
	deriveViewerKey,
	ANON_COOKIE
} from '$lib/server/modules/provider-analytics';
import { asId } from '$lib/server/shared/ids';
import {
	getActiveLexiconForSearch,
	listActiveSearchAreas
} from '$lib/server/modules/platform-configuration';

export const _requiredRole: Role = 'anonymous';

export const GET: RequestHandler = async ({ url, locals, cookies, getClientAddress }) => {
	const db = getDb();
	const limited = await consumeRateLimit(
		db,
		bucketSpec('search_query'),
		`ip:${getClientAddress()}`,
		new Date()
	);
	if (!limited.ok) {
		const mapped = useCaseErrorToHttp(limited.error);
		return json(mapped.body, { status: mapped.status });
	}

	const [lexicon, areas] = await Promise.all([
		getActiveLexiconForSearch(db),
		listActiveSearchAreas(db)
	]);
	const cursor = url.searchParams.get('cursor');
	const priceMin = parseOptionalFiniteNumber(url.searchParams.get('priceMin'));
	const priceMax = parseOptionalFiniteNumber(url.searchParams.get('priceMax'));
	const minRating = parseOptionalFiniteNumber(url.searchParams.get('minRating'));
	const minReviews = parseOptionalFiniteNumber(url.searchParams.get('minReviews'));
	const lat = parseOptionalCoord(url.searchParams.get('lat'), 90);
	const lng = parseOptionalCoord(url.searchParams.get('lng'));

	const result = await runSearch(
		db,
		{
			...(url.searchParams.get('q') ? { q: url.searchParams.get('q')! } : {}),
			verified: url.searchParams.get('verified') === '1',
			available: url.searchParams.get('available') === '1',
			...(minRating != null ? { minRating } : {}),
			...(minReviews != null ? { minReviews } : {}),
			lang: url.searchParams.getAll('lang'),
			tag: url.searchParams.getAll('tag'),
			...(priceMin != null ? { priceMin } : {}),
			...(priceMax != null ? { priceMax } : {}),
			...(lat != null ? { lat } : {}),
			...(lng != null ? { lng } : {}),
			...(url.searchParams.get('area') ? { areaSlug: url.searchParams.get('area')! } : {}),
			...(url.searchParams.get('near') === '1' ? { near: true } : {}),
			...(url.searchParams.get('limit') ? { limit: Number(url.searchParams.get('limit')) } : {}),
			...(cursor ? { cursor } : {}),
			...(readEnteredQuery(url.searchParams) ? { freeTextMode: 'rank' as const } : {}),
			lexicon,
			areas
		},
		locals.auth
	);

	if (cursor) {
		const now = new Date();
		const viewerKey = deriveViewerKey(locals.auth, cookies.get(ANON_COOKIE), now);
		const providerIds = result.cards.map((card) =>
			asId<'ProviderProfileId'>(card.providerProfileId)
		);
		void captureAppearance(db, providerIds, viewerKey, now);
	}

	return json(
		success(result.cards, {
			nextCursor: result.nextCursor,
			totalCount: result.totalCount,
			...(result.localMatchCount != null ? { localMatchCount: result.localMatchCount } : {}),
			...(result.availableTotalCount != null
				? { availableTotalCount: result.availableTotalCount }
				: {}),
			appliedIntents: JSON.stringify(result.appliedIntents),
			...(result.relaxation ? { relaxation: JSON.stringify(result.relaxation) } : {})
		}),
		{ headers: { 'cache-control': DISCOVERY_CACHE_CONTROL } }
	);
};
