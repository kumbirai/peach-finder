import type { LexiconEntryType } from './maps-to';
import { emptyStructuredQuery, type AppliedIntent, type StructuredQuery } from './structured-query';

export type LexiconEntry = {
	term: string;
	entryType: LexiconEntryType;
	mapsTo: unknown;
};

export type ManualFilters = {
	availableNow?: boolean;
	verified?: boolean;
	languageCodes?: string[];
	serviceTagIds?: string[];
	minRating?: number;
	minReviews?: number;
	priceMin?: number;
	priceMax?: number;
	nearMe?: boolean;
};

export type ParseConfig = {
	highlyRatedMinAverage: number;
	highlyRatedMinReviews: number;
};

/** An active service area a seeker can name in a query ("in Sandton"). */
export type SearchArea = {
	slug: string;
	name: string;
};

const DEFAULT_PARSE_CONFIG: ParseConfig = {
	highlyRatedMinAverage: 4.5,
	highlyRatedMinReviews: 3
};

const STOPWORDS = new Set([
	'who',
	'the',
	'a',
	'an',
	'and',
	'or',
	'with',
	'for',
	'in',
	'on',
	'at',
	'near',
	'around',
	'close',
	'to',
	'by',
	'please'
]);
const VERTICAL_NOISE = new Set([
	'massage',
	'massages',
	'therapist',
	'therapists',
	'therapy',
	'masseuse',
	'masseur'
]);
const MAX_PHRASE_TOKENS = 4;

/** Rand amounts: "R700", "R 1 200", "R1,200", "700 rand". */
const AMOUNT = String.raw`(?:r\s?(\d{1,3}(?:[ ,]\d{3})+|\d+)|(\d{1,3}(?:[ ,]\d{3})+|\d+)\s?rand)`;
const PRICE_RANGE = new RegExp(
	String.raw`\b(?:between\s+)?${AMOUNT}\s*(?:-|–|to|and)\s*${AMOUNT}(?![\w])`,
	'i'
);
const PRICE_MAX = new RegExp(
	String.raw`(?:\b(?:under|below|less\s+than|cheaper\s+than|up\s+to|at\s+most|max(?:imum)?|no\s+more\s+than)|<)\s*${AMOUNT}(?![\w])`,
	'i'
);
const PRICE_MIN = new RegExp(
	String.raw`\b(?:over|above|more\s+than|at\s+least|min(?:imum)?|from)\s*${AMOUNT}(?![\w])`,
	'i'
);

type PriceBounds = { minCents: number | null; maxCents: number | null };

function amountToCents(match: RegExpExecArray, offset: number): number | null {
	const digits = (match[offset] ?? match[offset + 1] ?? '').replace(/[ ,]/g, '');
	const rands = Number(digits);
	return Number.isSafeInteger(rands) && rands > 0 ? rands * 100 : null;
}

/** Pulls price phrases out of the raw query so the remaining words can be tokenised. */
function extractPrice(raw: string): { rest: string; bounds: PriceBounds } {
	const bounds: PriceBounds = { minCents: null, maxCents: null };
	let rest = raw;
	const range = PRICE_RANGE.exec(rest);
	if (range) {
		const low = amountToCents(range, 1);
		const high = amountToCents(range, 3);
		if (low != null && high != null) {
			bounds.minCents = Math.min(low, high);
			bounds.maxCents = Math.max(low, high);
			rest = rest.replace(range[0], ' ');
		}
	}
	const max = bounds.maxCents == null ? PRICE_MAX.exec(rest) : null;
	if (max) {
		bounds.maxCents = amountToCents(max, 1);
		rest = rest.replace(max[0], ' ');
	}
	const min = bounds.minCents == null ? PRICE_MIN.exec(rest) : null;
	if (min) {
		bounds.minCents = amountToCents(min, 1);
		rest = rest.replace(min[0], ' ');
	}
	return { rest, bounds };
}

export function formatRandIntent(cents: number): string {
	return `R${Math.round(cents / 100)}`;
}

function normalize(raw: string): string[] {
	return raw
		.toLowerCase()
		.replace(/[^a-z0-9\s]/g, ' ')
		.split(/\s+/)
		.filter(Boolean);
}

function findLongestMatch(
	tokens: string[],
	index: number,
	lexicon: LexiconEntry[]
): LexiconEntry | null {
	for (let len = Math.min(MAX_PHRASE_TOKENS, tokens.length - index); len >= 1; len--) {
		const phrase = tokens.slice(index, index + len).join(' ');
		const hit = lexicon.find((e) => e.term.toLowerCase() === phrase);
		if (hit) return hit;
	}
	return null;
}

type AreaMatch = { area: SearchArea; tokenCount: number };

function findAreaMatch(tokens: string[], index: number, areas: SearchArea[]): AreaMatch | null {
	for (let len = Math.min(MAX_PHRASE_TOKENS, tokens.length - index); len >= 1; len--) {
		const phrase = tokens.slice(index, index + len).join(' ');
		const area = areas.find((candidate) => normalize(candidate.name).join(' ') === phrase);
		if (area) return { area, tokenCount: len };
	}
	return null;
}

function applyMapsTo(sq: StructuredQuery, entry: LexiconEntry, config: ParseConfig): void {
	const maps = entry.mapsTo as Record<string, unknown>;
	switch (entry.entryType) {
		case 'service_term':
			if (typeof maps.serviceTagId === 'string') {
				sq.serviceTagIds.push(maps.serviceTagId);
				sq.appliedIntents.push({
					key: `tag:${maps.serviceTagId}`,
					label: entry.term,
					source: 'query'
				});
			}
			break;
		case 'language':
			if (typeof maps.language === 'string') {
				sq.languageCodes.push(maps.language);
				sq.appliedIntents.push({
					key: `lang:${maps.language}`,
					label: entry.term,
					source: 'query'
				});
			}
			break;
		case 'intent_availability':
			sq.availableNow = true;
			sq.appliedIntents.push({ key: 'available', label: 'Available now', source: 'query' });
			break;
		case 'intent_rating': {
			const value = typeof maps.value === 'number' ? maps.value : config.highlyRatedMinAverage;
			const minCount =
				typeof maps.minCount === 'number' ? maps.minCount : config.highlyRatedMinReviews;
			sq.minRating = value;
			sq.minRatingCount = minCount;
			sq.appliedIntents.push({
				key: 'highlyRated',
				label: ratingIntentLabel(value, minCount, true),
				source: 'query'
			});
			break;
		}
		case 'intent_verification':
			sq.verified = true;
			sq.appliedIntents.push({ key: 'verified', label: 'Verified', source: 'query' });
			break;
		case 'intent_proximity':
			sq.nearMe = true;
			sq.appliedIntents.push({ key: 'near', label: 'Near me', source: 'query' });
			break;
		default:
			break;
	}
}

export function parseQuery(
	rawQuery: string,
	lexicon: LexiconEntry[],
	manual: ManualFilters,
	config: ParseConfig = DEFAULT_PARSE_CONFIG,
	areas: SearchArea[] = []
): StructuredQuery {
	const sq = emptyStructuredQuery();
	const { rest, bounds } = extractPrice(rawQuery);
	const tokens = normalize(rest);
	const leftovers: string[] = [];
	let i = 0;
	while (i < tokens.length) {
		const match = findLongestMatch(tokens, i, lexicon);
		if (match) {
			applyMapsTo(sq, match, config);
			i += match.term.split(/\s+/).length;
			continue;
		}
		const areaMatch = sq.areaSlug == null ? findAreaMatch(tokens, i, areas) : null;
		if (areaMatch) {
			sq.areaSlug = areaMatch.area.slug;
			sq.appliedIntents.push({
				key: `area:${areaMatch.area.slug}`,
				label: areaMatch.area.name,
				source: 'query'
			});
			i += areaMatch.tokenCount;
			continue;
		}
		if (STOPWORDS.has(tokens[i]!) || VERTICAL_NOISE.has(tokens[i]!)) {
			i++;
			continue;
		}
		leftovers.push(tokens[i]!);
		i++;
	}
	sq.freeText = leftovers.join(' ');
	if (bounds.minCents != null) {
		sq.priceMin = bounds.minCents;
		sq.appliedIntents.push({
			key: `priceMin:${bounds.minCents}`,
			label: `From ${formatRandIntent(bounds.minCents)}`,
			source: 'query'
		});
	}
	if (bounds.maxCents != null) {
		sq.priceMax = bounds.maxCents;
		sq.appliedIntents.push({
			key: `priceMax:${bounds.maxCents}`,
			label: `Under ${formatRandIntent(bounds.maxCents)}`,
			source: 'query'
		});
	}

	if (manual.availableNow) {
		sq.availableNow = true;
		sq.appliedIntents.push({ key: 'available', label: 'Available now', source: 'manual' });
	}
	if (manual.verified) {
		sq.verified = true;
		sq.appliedIntents.push({ key: 'verified', label: 'Verified', source: 'manual' });
	}
	if (manual.languageCodes?.length) {
		for (const code of manual.languageCodes) {
			if (!sq.languageCodes.includes(code)) {
				sq.languageCodes.push(code);
				const label =
					lexicon.find(
						(entry) =>
							entry.entryType === 'language' &&
							(entry.mapsTo as { language?: string }).language === code
					)?.term ?? code;
				sq.appliedIntents.push({
					key: `lang:${code}`,
					label: label.charAt(0).toUpperCase() + label.slice(1),
					source: 'manual'
				});
			}
		}
	}
	if (manual.serviceTagIds?.length) {
		for (const id of manual.serviceTagIds) {
			if (!sq.serviceTagIds.includes(id)) {
				sq.serviceTagIds.push(id);
				const label =
					lexicon.find(
						(entry) =>
							entry.entryType === 'service_term' &&
							(entry.mapsTo as { serviceTagId?: string }).serviceTagId === id
					)?.term ?? 'Service';
				sq.appliedIntents.push({
					key: `tag:${id}`,
					label: label.charAt(0).toUpperCase() + label.slice(1),
					source: 'manual'
				});
			}
		}
	}
	if (manual.minRating != null) {
		sq.minRating = Math.max(sq.minRating ?? 0, manual.minRating);
		const hasHighlyRatedIntent = sq.appliedIntents.some(
			(intent) => intent.key === 'highlyRated' && intent.source === 'query'
		);
		if (manual.minReviews != null) {
			sq.minRatingCount = manual.minReviews;
		} else if (hasHighlyRatedIntent) {
			sq.minRatingCount = Math.max(sq.minRatingCount, 1);
		} else {
			// Manual-only rating: require ≥1 review so zero-review providers stay "New" (FR-REV-05).
			sq.minRatingCount = 1;
		}
		const isHighlyRated =
			manual.minReviews != null &&
			manual.minReviews >= config.highlyRatedMinReviews &&
			manual.minRating >= config.highlyRatedMinAverage;
		if (
			!sq.appliedIntents.some((intent) => intent.key === 'highlyRated' || intent.key === 'rating')
		) {
			sq.appliedIntents.push({
				key: isHighlyRated ? 'highlyRated' : 'rating',
				label: ratingIntentLabel(sq.minRating, sq.minRatingCount, isHighlyRated),
				source: 'manual'
			});
		}
	}
	if (manual.priceMin != null) {
		sq.priceMin = manual.priceMin;
		sq.appliedIntents.push({
			key: `priceMin:${manual.priceMin}`,
			label: `From ${formatRandIntent(manual.priceMin)}`,
			source: 'manual'
		});
	}
	if (manual.priceMax != null) {
		sq.priceMax = manual.priceMax;
		sq.appliedIntents.push({
			key: `priceMax:${manual.priceMax}`,
			label: `Under ${formatRandIntent(manual.priceMax)}`,
			source: 'manual'
		});
	}
	if (manual.nearMe) {
		sq.nearMe = true;
		if (!sq.appliedIntents.some((intent) => intent.key === 'near')) {
			sq.appliedIntents.push({ key: 'near', label: 'Near me', source: 'manual' });
		}
	}

	return sq;
}

export function ratingIntentLabel(
	minRating: number,
	minCount: number,
	highlyRated: boolean
): string {
	const reviews = `${minCount} review${minCount === 1 ? '' : 's'}`;
	if (highlyRated) return `Highly rated (${minRating}+, ${reviews})`;
	if (minCount > 1) return `Rating ${minRating}+ (${reviews})`;
	return `Rating ${minRating}+`;
}

export function dedupeIntents(intents: AppliedIntent[]): AppliedIntent[] {
	const seen = new Set<string>();
	return intents.filter((intent) => {
		if (seen.has(intent.key)) return false;
		seen.add(intent.key);
		return true;
	});
}
