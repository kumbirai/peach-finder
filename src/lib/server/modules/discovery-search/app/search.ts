import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { availabilityCutoff } from '../../../shared/availability-window';
import {
	E2E_DISCOVERY_EMAIL_PATTERN,
	UI_SEED_DISPLAY_NAME_PREFIX,
	syntheticDiscoveryProfilesAllowed
} from '../../../shared/synthetic-discovery';
import type { Database } from '../../../db';
import type { AuthContext } from '../../../shared/auth-context';
import { getConfig } from '../../platform-configuration';
import { LOCAL_PROXIMITY_RADIUS_KM } from '../domain/local-radius';
import { parseSortKey, SEARCH_SORT_KEY_LENGTH } from '../domain/search-cursor';
import { dedupeIntents, parseQuery, type SearchArea } from '../domain/parse-query';
import { suggestRelaxation, type RelaxationSuggestion } from '../domain/suggest-relaxation';
import type { StructuredQuery } from '../domain/structured-query';
import { resolveSearchCoords } from './resolve-search-coords';
import {
	toSearchCard,
	toSuggestions,
	type SearchCard,
	type SearchCardRow,
	type Suggestion
} from './serializers';

export type SearchInput = {
	q?: string;
	available?: boolean;
	verified?: boolean;
	minRating?: number;
	minReviews?: number;
	lang?: string[];
	tag?: string[];
	priceMin?: number;
	priceMax?: number;
	lat?: number;
	lng?: number;
	areaSlug?: string;
	near?: boolean;
	limit?: number;
	cursor?: string;
	/**
	 * `rank` when `q` is the residue of an already-parsed natural-language query: leftover words
	 * then only order results instead of excluding them (B-01).
	 */
	freeTextMode?: 'filter' | 'rank';
	lexicon: Array<{ term: string; entryType: string; mapsTo: unknown }>;
	areas?: SearchArea[];
};

export type SearchResult = {
	cards: SearchCard[];
	nextCursor: string | null;
	/** Every match for the query, across all pages. */
	totalCount: number;
	/** Matches within {@link LOCAL_PROXIMITY_RADIUS_KM} when a proximity anchor is set. */
	localMatchCount: number | null;
	/** Available therapists in the full result set (PF-18). */
	availableTotalCount: number | null;
	appliedIntents: Array<{ key: string; label: string; source: string }>;
	proximityLabel: string | null;
	localRadiusKm: number;
	relaxation: RelaxationSuggestion | null;
};

function buildStructuredQuery(input: SearchInput): StructuredQuery {
	const sq = parseQuery(
		input.q ?? '',
		input.lexicon as never,
		{
			...(input.available !== undefined ? { availableNow: input.available } : {}),
			...(input.verified !== undefined ? { verified: input.verified } : {}),
			...(input.lang ? { languageCodes: input.lang } : {}),
			...(input.tag ? { serviceTagIds: input.tag } : {}),
			...(input.minRating !== undefined && Number.isFinite(input.minRating)
				? { minRating: input.minRating }
				: {}),
			...(input.minReviews !== undefined && Number.isFinite(input.minReviews)
				? { minReviews: input.minReviews }
				: {}),
			...(input.priceMin !== undefined ? { priceMin: input.priceMin } : {}),
			...(input.priceMax !== undefined ? { priceMax: input.priceMax } : {}),
			...(input.near || (input.lat != null && input.lng != null) || input.areaSlug
				? { nearMe: true }
				: {})
		},
		{
			highlyRatedMinAverage: getConfig('provider-reviews.highly_rated_min_average'),
			highlyRatedMinReviews: getConfig('provider-reviews.highly_rated_min_reviews')
		},
		input.areas ?? []
	);
	if (input.areaSlug?.trim()) sq.areaSlug = input.areaSlug.trim();
	if (sq.areaSlug) sq.nearMe = true;
	sq.appliedIntents = dedupeIntents(sq.appliedIntents);
	return sq;
}

const searchCursor = z.object({
	key: z.array(z.number().finite()).length(SEARCH_SORT_KEY_LENGTH),
	id: z.string().uuid()
});

function decodeCursor(cursor: string | undefined) {
	if (!cursor || cursor.length > 512) return null;
	try {
		const parsed = searchCursor.safeParse(JSON.parse(Buffer.from(cursor, 'base64url').toString()));
		return parsed.success ? parsed.data : null;
	} catch {
		return null;
	}
}

export async function runSearch(
	db: Database,
	input: SearchInput,
	viewer: AuthContext,
	now = new Date()
): Promise<SearchResult> {
	const sq = buildStructuredQuery(input);
	const coords = await resolveSearchCoords(db, {
		...(input.lat != null ? { lat: input.lat } : {}),
		...(input.lng != null ? { lng: input.lng } : {}),
		...(sq.areaSlug ? { areaSlug: sq.areaSlug } : {})
	});
	const limit = Number.isFinite(input.limit)
		? Math.min(Math.max(Math.trunc(input.limit!), 1), 50)
		: 20;
	const cursor = decodeCursor(input.cursor);
	const availabilityExpiryMinutes = getConfig('provider-availability.expiry_minutes');
	const cutoff = availabilityCutoff(now, availabilityExpiryMinutes).toISOString();
	const isAvailable = sql`(p.availability_state = 'available' AND
		COALESCE(p.availability_set_at > ${cutoff}::timestamptz, false))`;
	const viewerId = viewer.userId;
	const langCodes = sq.languageCodes;
	const tagIds = sq.serviceTagIds;
	const lat = coords.lat;
	const lng = coords.lng;
	const skipLang = langCodes.length === 0;
	const skipTags = tagIds.length === 0;
	const parsedStructure = sq.appliedIntents.some((intent) => intent.source === 'query');
	const freeTextFilters = sq.freeText !== '' && input.freeTextMode !== 'rank' && !parsedStructure;
	const allowSyntheticProfiles = syntheticDiscoveryProfilesAllowed();
	const publicCatalogClause = allowSyntheticProfiles
		? sql`true`
		: sql`(
			p.display_name NOT LIKE ${`${UI_SEED_DISPLAY_NAME_PREFIX}%`}
			AND NOT EXISTS (
				SELECT 1
				FROM identity_and_access."user" discovery_owner
				WHERE discovery_owner.id = p.owner_id
					AND discovery_owner.email ~ ${E2E_DISCOVERY_EMAIL_PATTERN}
			)
		)`;
	const langClause = skipLang
		? sql`true`
		: sql`p.language_codes && ARRAY[${sql.join(
				langCodes.map((code) => sql`${code}`),
				sql`, `
			)}]::text[]`;
	const tagClause = skipTags
		? sql`true`
		: sql`NOT EXISTS (
			SELECT 1
			FROM unnest(ARRAY[${sql.join(
				tagIds.map((id) => sql`${id}`),
				sql`, `
			)}]::text[]) AS requested(id)
			WHERE NOT (requested.id = ANY(p.service_tag_ids::text[]))
				AND NOT EXISTS (
					SELECT 1 FROM provider_profile.service_tag tag
					JOIN provider_profile.service service ON service.provider_profile_id = p.provider_profile_id
					WHERE tag.id::text = requested.id
						AND lower(trim(service.name)) = lower(trim(tag.name))
				)
		)`;

	const rows = await db.execute(sql`
		WITH matches AS (
		SELECT
			p.provider_profile_id,
			p.display_name,
			p.photo_primary_url,
			p.intro_extract,
			p.availability_state,
			p.availability_set_at,
			${isAvailable} AS is_available,
			p.last_activity_at,
			p.rating_average,
			p.rating_count,
			p.badge_identity_verified,
			p.badge_active_this_week,
			p.is_featured,
			p.price_min_cents,
			p.language_codes,
			a.name AS area_name,
			CASE WHEN ${lat}::double precision IS NULL THEN NULL ELSE
				6371 * acos(LEAST(1, GREATEST(-1,
					cos(radians(${lat}::double precision)) * cos(radians(a.centroid_lat)) *
					cos(radians(a.centroid_lng) - radians(${lng}::double precision)) +
					sin(radians(${lat}::double precision)) * sin(radians(a.centroid_lat))
				)))
			END AS distance_km,
			CASE
				WHEN ${sq.freeText} = '' THEN 0
				ELSE ts_rank(p.intro_tsvector, plainto_tsquery('english', ${sq.freeText}))
			END AS rel_rank
		FROM discovery_search.search_projection p
		JOIN platform_configuration.area a ON a.id = p.area_id
		WHERE
			(${sq.availableNow} = false OR ${isAvailable})
			AND (${sq.verified} = false OR p.badge_identity_verified = true)
			AND (
				${sq.minRating}::double precision IS NULL
				OR (p.rating_average >= ${sq.minRating}::double precision AND p.rating_count >= ${sq.minRatingCount}::double precision)
			)
			AND (${langClause})
			AND (${tagClause})
			AND (${sq.priceMax}::double precision IS NULL OR p.price_min_cents <= ${sq.priceMax}::double precision)
			AND (${sq.priceMin}::double precision IS NULL OR p.price_max_cents >= ${sq.priceMin}::double precision)
			AND (
				${freeTextFilters} = false
				OR p.intro_tsvector @@ plainto_tsquery('english', ${sq.freeText})
				OR p.search_text % ${sq.freeText}
			)
			AND (
				${viewerId}::uuid IS NULL
				OR NOT EXISTS (
					SELECT 1 FROM discovery_search.blocked_pair b
					WHERE b.blocker_id = p.owner_id AND b.blocked_id = ${viewerId}::uuid
				)
			)
			AND (${publicCatalogClause})
		), ranked AS (
			-- Normalize descending columns and null ordering into a single ascending cursor key.
			SELECT
				matches.*,
				count(*) OVER () AS total_count,
				CASE
					WHEN ${lat}::double precision IS NULL THEN NULL
					ELSE count(*) FILTER (
						WHERE distance_km IS NULL OR distance_km <= ${LOCAL_PROXIMITY_RADIUS_KM}
					) OVER ()
				END AS local_match_count,
				CASE
					WHEN ${lat}::double precision IS NULL THEN count(*) FILTER (WHERE is_available) OVER ()
					ELSE count(*) FILTER (
						WHERE is_available
							AND (distance_km IS NULL OR distance_km <= ${LOCAL_PROXIMITY_RADIUS_KM})
					) OVER ()
				END AS available_total_count,
				ARRAY[
				CASE
					WHEN ${lat}::double precision IS NULL THEN 0
					WHEN distance_km IS NULL OR distance_km > ${LOCAL_PROXIMITY_RADIUS_KM} THEN 1
					ELSE 0
				END,
				-is_available::int,
				CASE WHEN is_available THEN -extract(epoch FROM availability_set_at) ELSE 0 END,
				-is_featured::int,
				-rel_rank,
				-(photo_primary_url IS NOT NULL)::int,
				COALESCE(distance_km, 21000),
				-badge_active_this_week::int,
				COALESCE(-extract(epoch FROM last_activity_at), 1e20),
				COALESCE(-rating_average, 1),
				-rating_count
			]::double precision[] AS sort_key
			FROM matches
		)
		SELECT * FROM ranked
		${
			cursor
				? sql`WHERE (sort_key, provider_profile_id) >
			(ARRAY[${sql.join(
				cursor.key.map((key) => sql`${key}`),
				sql`, `
			)}]::double precision[], ${cursor.id}::uuid)`
				: sql``
		}
		ORDER BY sort_key, provider_profile_id
		LIMIT ${limit + 1}
	`);

	const resultRows = rows.map((row) => ({
		providerProfileId: String(row.provider_profile_id),
		displayName: String(row.display_name),
		photoPrimaryUrl: row.photo_primary_url ? String(row.photo_primary_url) : null,
		introExtract: String(row.intro_extract ?? ''),
		availabilityState: String(row.availability_state),
		availabilitySetAt: row.availability_set_at ? new Date(String(row.availability_set_at)) : null,
		ratingAverage: row.rating_average != null ? String(row.rating_average) : null,
		ratingCount: Number(row.rating_count ?? 0),
		badgeIdentityVerified: Boolean(row.badge_identity_verified),
		badgeActiveThisWeek: Boolean(row.badge_active_this_week),
		isFeatured: Boolean(row.is_featured),
		priceMinCents: row.price_min_cents != null ? Number(row.price_min_cents) : null,
		areaName: String(row.area_name),
		distanceKm: row.distance_km != null ? Number(row.distance_km) : null,
		languageCodes: Array.isArray(row.language_codes)
			? (row.language_codes as string[]).map(String)
			: []
	})) satisfies SearchCardRow[];
	const totalCount = rows.length > 0 ? Number(rows[0]!.total_count) : 0;
	const localMatchCount =
		rows.length > 0 && rows[0]!.local_match_count != null
			? Number(rows[0]!.local_match_count)
			: null;
	const availableTotalCount =
		rows.length > 0 && rows[0]!.available_total_count != null
			? Number(rows[0]!.available_total_count)
			: null;
	const hasMore = resultRows.length > limit;
	const page = hasMore ? resultRows.slice(0, limit) : resultRows;
	const cards = page.map((row) => toSearchCard(row, viewer, availabilityExpiryMinutes, now));
	const last = hasMore ? rows[limit - 1] : undefined;
	const sortKey = last ? parseSortKey(last.sort_key) : null;
	const nextCursor =
		last && sortKey
			? Buffer.from(
					JSON.stringify({ key: sortKey, id: String(last.provider_profile_id) })
				).toString('base64url')
			: null;

	const proximityLabel =
		lat != null && lng != null ? (coords.areaName ? `Near ${coords.areaName}` : 'Near you') : null;

	const relaxationQuery = cards.length === 0 && sq.areaSlug ? { ...sq, nearMe: false } : sq;
	const relaxation = cards.length === 0 ? suggestRelaxation(relaxationQuery) : null;

	return {
		cards,
		nextCursor,
		totalCount,
		localMatchCount,
		availableTotalCount,
		appliedIntents: sq.appliedIntents,
		proximityLabel,
		localRadiusKm: LOCAL_PROXIMITY_RADIUS_KM,
		relaxation
	};
}

export async function runSuggest(
	db: Database,
	prefix: string,
	limit = 8,
	kind?: 'area'
): Promise<Suggestion[]> {
	const q = prefix.trim().toLowerCase();
	if (!q) return [];

	if (kind === 'area') {
		return db.execute<Suggestion>(sql`
			SELECT slug AS term, 'area' AS kind, name AS label
			FROM platform_configuration.area
			WHERE is_active = true
				AND (starts_with(lower(name), ${q}) OR name % ${q})
			ORDER BY starts_with(lower(name), ${q}) DESC, similarity(name, ${q}) DESC, name, slug
			LIMIT ${limit}
		`);
	}

	const rows = await db.execute(sql`
		SELECT term, kind
		FROM discovery_search.suggest_term
		WHERE is_active = true
			AND (term ILIKE ${`${q}%`} OR term % ${q})
		ORDER BY (term ILIKE ${`${q}%`}) DESC,
			similarity(term, ${q}) DESC,
			term
		LIMIT ${limit}
	`);

	return toSuggestions(rows as unknown as Array<{ term: string; kind: string }>);
}
