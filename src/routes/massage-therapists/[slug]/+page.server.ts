import { error, redirect } from '@sveltejs/kit';
import { readDiscoverySearchParams } from '$lib/search-url';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { publicAppOrigin } from '$lib/server/env';
import {
	canonicalizeNaturalLanguageDiscoveryUrl,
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
import { areaLandingSearchHref, resolveAreaLandingCanonical } from '$lib/seo/area-search-url';
import { resolveAreaLandingFaqs, resolveAreaLandingIntro } from '$lib/seo/area-landing-content';
import { buildAreaLandingDescription, buildAreaLandingTitle } from '$lib/seo/area-landing-meta';
import { buildAreaLandingJsonLdGraph } from '$lib/seo/json-ld';

export const _requiredRole: Role = 'anonymous';

export async function load({ params, url, locals, setHeaders, cookies, parent }) {
	const { seo } = await parent();
	const slug = params.slug?.trim();
	if (!slug) error(404, 'Area not found');

	const db = getDb();
	const area = await getActiveAreaBySlug(db, slug);
	if (!area) error(404, 'Area not found');

	setHeaders({ 'cache-control': DISCOVERY_CACHE_CONTROL });
	startMessageJourney(cookies, new Date());

	const [lexicon, areas] = await Promise.all([
		getActiveLexiconForSearch(db),
		listActiveSearchAreas(db)
	]);

	const search = readDiscoverySearchParams(url);
	const nlRedirect = canonicalizeNaturalLanguageDiscoveryUrl(
		url,
		search,
		lexicon,
		areas,
		(params) => {
			params.delete('area');
			params.delete('near');
			const state = readDiscoverySearchParams(
				new URL(`https://pf.local/?${params.toString()}`)
			);
			return areaLandingSearchHref(slug, state);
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
		areas,
		fixedAreaSlug: slug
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

	const origin = publicAppOrigin();
	const { canonical, noindex } = resolveAreaLandingCanonical(origin, slug, url, state);
	const intro = resolveAreaLandingIntro(slug, area.name);
	const faqs = resolveAreaLandingFaqs({ slug, name: area.name });

	return {
		seo,
		area: { slug, name: area.name },
		canonical,
		robotsNoindex: noindex,
		metaTitle: buildAreaLandingTitle(area.name),
		metaDescription: buildAreaLandingDescription(area.name),
		intro,
		faqs,
		structuredData: buildAreaLandingJsonLdGraph(
			{
				origin,
				areaSlug: slug,
				areaName: area.name,
				canonicalUrl: canonical
			},
			result.cards.map((c) => c.providerProfileId),
			faqs
		),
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
		near: true,
		nearDisabled: false,
		lat: null,
		lng: null,
		areaSlug: slug
	};
}