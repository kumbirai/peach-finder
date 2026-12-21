import type { UserId } from '../../shared/ids';
import { runSearch, runSuggest, type SearchInput, type SearchResult } from './app/search';
import { runDiscoveryRouteSearch as runDiscoveryRouteSearchApp } from './app/route-search';
import { recordUnmatchedQuery } from './infra/unmatched-queries';
import type { Database } from '../../db';

export {
	parseMapsTo,
	synonymPointsAtItself,
	LEXICON_ENTRY_TYPES,
	type LexiconEntryType
} from './domain/maps-to';
export {
	parseQuery,
	dedupeIntents,
	type ManualFilters,
	type ParseConfig
} from './domain/parse-query';
export { suggestRelaxation, type RelaxationSuggestion } from './domain/suggest-relaxation';
export {
	resolveDeviceSearchArea,
	resolveSearchCoords,
	type ResolvedSearchCoords
} from './app/resolve-search-coords';
export { runSearch, runSuggest, type SearchInput, type SearchResult };
export {
	canonicalizeNaturalLanguageDiscoveryUrl,
	type DiscoveryRouteSearchResult
} from './app/route-search';

export function runDiscoveryRouteSearch(
	db: Database,
	input: Omit<Parameters<typeof runDiscoveryRouteSearchApp>[1], 'recordUnmatchedQuery'>
) {
	return runDiscoveryRouteSearchApp(db, {
		...input,
		recordUnmatchedQuery: (query) => recordUnmatchedQuery(db, query)
	});
}
export type { SearchCard, Suggestion } from './app/serializers';

export { removeSearchProjection } from './infra/projection-commands';
export { handleModerationProjectionRemove } from './infra/moderation-subscriptions';
export { handleListingLapsedProjectionRemove } from './infra/billing-subscriptions';
export { handleFeaturingActivated, handleFeaturingLapsed } from './infra/featuring-subscriptions';
export { upsertSearchProjection } from './infra/projection-upsert';
export {
	refreshSearchProjection,
	refreshSearchProjectionForGalleryPhoto,
	refreshSearchDisplayName,
	updateSearchBadgeFlag,
	mirrorAvailabilityOnProjection
} from './infra/projection-handlers';
export { handleUserBlocked, handleUserUnblocked } from './infra/subscriptions';
export {
	runSearchProjectionReconcile,
	corruptAvailabilityOnProjection,
	listDiscoverablePublishedProfileIds,
	type ProjectionReconcileResult
} from './infra/projection-reconcile';
export {
	listPublicSitemapProfileEntries,
	type PublicSitemapProfileEntry
} from './infra/sitemap-entries';
export {
	listAreaSlugsWithPublicListings,
	type AreaWithPublicListings
} from './infra/area-listing-slugs';

export async function exportFor(_userId: UserId): Promise<Record<string, never>> {
	return {};
}
