import { redirect } from '@sveltejs/kit';
import { readDiscoverySearchParams } from '$lib/search-url';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import {
	canonicalizeNaturalLanguageDiscoveryUrl,
	resolveDeviceSearchArea,
	runDiscoveryRouteSearch
} from '$lib/server/modules/discovery-search';
import { DISCOVERY_CACHE_CONTROL } from '$lib/server/modules/discovery-search/discovery-cache';
import {
	getActiveAreaBySlug,
	getActiveLexiconForSearch,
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
import { homeAreaDiscoveryRedirect } from '$lib/seo/area-landing-redirect';

export const _requiredRole: Role = 'anonymous';

export async function load({ url, locals, setHeaders, cookies, parent }) {
	const { seo } = await parent();
	setHeaders({ 'cache-control': DISCOVERY_CACHE_CONTROL });
	startMessageJourney(cookies, new Date());

	const db = getDb();
	const areaSlug = url.searchParams.get('area')?.trim();
	const areaRedirect =
		areaSlug && (await getActiveAreaBySlug(db, areaSlug)) && homeAreaDiscoveryRedirect(url);
	if (areaRedirect) redirect(301, areaRedirect);
	const search = readDiscoverySearchParams(url);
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
	const nlRedirect = canonicalizeNaturalLanguageDiscoveryUrl(
		url,
		search,
		lexicon,
		areas,
		(params) => {
			const qs = params.toString();
			return qs ? `/?${qs}` : '/';
		}
	);
	if (nlRedirect) redirect(302, nlRedirect);

	const cursor = url.searchParams.get('cursor');
	const rawLimit = url.searchParams.get('limit');
	const requestedLimit = rawLimit == null || rawLimit.trim() === '' ? Number.NaN : Number(rawLimit);
	const limit = Number.isFinite(requestedLimit)
		? Math.min(Math.max(Math.trunc(requestedLimit), 1), 20)
		: null;

	const discovery = await runDiscoveryRouteSearch(db, {
		url,
		auth: locals.auth,
		lexicon,
		areas
	});
	const { state, ...result } = discovery;

	const now = new Date();
	const viewerKey = deriveViewerKey(locals.auth, cookies.get(ANON_COOKIE), now);
	const providerIds = [...result.cards, ...(result.alternatives?.cards ?? [])].map((card) =>
		asId<'ProviderProfileId'>(card.providerProfileId)
	);
	void captureAppearance(db, providerIds, viewerKey, now);
	if (!cursor && state.tags.length > 0) {
		void captureFilterUsage(db, state.tags, now);
	}

	return {
		seo,
		...result,
		continuationPage: Boolean(cursor),
		pageLimit: limit,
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
