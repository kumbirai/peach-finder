import { describe, expect, it } from 'vitest';
import { parseQuery } from './parse-query';

const DEEP_TISSUE_TAG = '01900000-0000-7000-8000-000000000201';

const lexicon = [
	{ term: 'zulu', entryType: 'language' as const, mapsTo: { language: 'zu' } },
	{ term: 'speaks zulu', entryType: 'language' as const, mapsTo: { language: 'zu' } },
	{
		term: 'deep tissue',
		entryType: 'service_term' as const,
		mapsTo: { serviceTagId: DEEP_TISSUE_TAG }
	},
	{
		term: 'available now',
		entryType: 'intent_availability' as const,
		mapsTo: { filter: 'available_now' }
	},
	{
		term: 'available tonight',
		entryType: 'intent_availability' as const,
		mapsTo: { filter: 'available_now' }
	},
	{ term: 'highly rated', entryType: 'intent_rating' as const, mapsTo: { filter: 'highly_rated' } },
	{ term: 'verified', entryType: 'intent_verification' as const, mapsTo: { filter: 'verified' } },
	{ term: 'near me', entryType: 'intent_proximity' as const, mapsTo: { filter: 'near_me' } }
];

const config = { highlyRatedMinAverage: 4.5, highlyRatedMinReviews: 3 };

describe('parseQuery', () => {
	it('parses language and availability intents from free text', () => {
		const sq = parseQuery('massage therapist who speaks zulu available now', lexicon, {}, config);
		expect(sq.languageCodes).toContain('zu');
		expect(sq.availableNow).toBe(true);
		expect(sq.freeText).toBe('');
	});

	it('merges manual filters', () => {
		const sq = parseQuery('', lexicon, { verified: true }, config);
		expect(sq.verified).toBe(true);
	});

	it('TC-DISC-02a: Massage therapist available now', () => {
		const sq = parseQuery('Massage therapist available now', lexicon, {}, config);
		expect(sq.availableNow).toBe(true);
		expect(sq.freeText).toBe('');
	});

	it('TC-DISC-02a: Deep tissue massage near me', () => {
		const sq = parseQuery('Deep tissue massage near me', lexicon, {}, config);
		expect(sq.serviceTagIds).toEqual([DEEP_TISSUE_TAG]);
		expect(sq.nearMe).toBe(true);
		expect(sq.freeText).toBe('');
	});

	it('TC-DISC-02a: Massage therapist available tonight maps to available now', () => {
		const sq = parseQuery('Massage therapist available tonight', lexicon, {}, config);
		expect(sq.availableNow).toBe(true);
		expect(sq.freeText).toBe('');
	});

	it('TC-DISC-02a: Highly rated massage therapist', () => {
		const sq = parseQuery('Highly rated massage therapist', lexicon, {}, config);
		expect(sq.minRating).toBe(4.5);
		expect(sq.minRatingCount).toBe(3);
		expect(sq.freeText).toBe('');
	});

	it('TC-REV-04a: highly rated intent uses configured threshold defaults', () => {
		const sq = parseQuery('highly rated', lexicon, {}, config);
		expect(sq.minRating).toBe(4.5);
		expect(sq.minRatingCount).toBe(3);
		expect(sq.appliedIntents).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					key: 'highlyRated',
					label: 'Highly rated (4.5+, 3 reviews)',
					source: 'query'
				})
			])
		);
	});

	it('TC-REV-04a: explicit minReviews URL param is not raised by empty-query defaults', () => {
		const sq = parseQuery('', lexicon, { minRating: 4, minReviews: 2 }, config);
		expect(sq.minRating).toBe(4);
		expect(sq.minRatingCount).toBe(2);
	});

	it('TC-DISC-02a: Massage therapist who speaks Zulu', () => {
		const sq = parseQuery('Massage therapist who speaks Zulu', lexicon, {}, config);
		expect(sq.languageCodes).toEqual(['zu']);
		expect(sq.freeText).toBe('');
	});

	it('TC-DISC-02b: identical parse for same query', () => {
		const a = parseQuery('Deep tissue massage near me', lexicon, {}, config);
		const b = parseQuery('Deep tissue massage near me', lexicon, {}, config);
		expect(a).toEqual(b);
	});

	it('TC-DISC-04: manual price and rating filters expose removable chip metadata', () => {
		const sq = parseQuery(
			'',
			lexicon,
			{ priceMax: 40_000, minRating: 4.8, languageCodes: ['zu'], verified: true },
			config
		);
		expect(sq.priceMax).toBe(40_000);
		expect(sq.minRating).toBe(4.8);
		expect(sq.minRatingCount).toBe(1);
		expect(sq.appliedIntents).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ key: 'priceMax:40000', label: 'Under R400', source: 'manual' }),
				expect.objectContaining({ key: 'rating', source: 'manual' }),
				expect.objectContaining({ key: 'lang:zu', source: 'manual' }),
				expect.objectContaining({ key: 'verified', source: 'manual' })
			])
		);
	});

	it('TC-DISC-04: manual rating filter requires at least one review', () => {
		const sq = parseQuery('', lexicon, { minRating: 4 }, config);
		expect(sq.minRatingCount).toBe(1);
	});

	it('TC-DISC-04: manual rating keeps lexicon min review count when query already set rating', () => {
		const sq = parseQuery('highly rated massage therapist', lexicon, { minRating: 4.8 }, config);
		expect(sq.minRating).toBe(4.8);
		expect(sq.minRatingCount).toBe(3);
	});

	describe('places and prices (B-01)', () => {
		const SWEDISH_TAG = '01900000-0000-7000-8000-000000000202';
		const withSwedish = [
			...lexicon,
			{
				term: 'swedish',
				entryType: 'service_term' as const,
				mapsTo: { serviceTagId: SWEDISH_TAG }
			}
		];
		const areas = [
			{ slug: 'sandton', name: 'Sandton' },
			{ slug: 'cape-town-cbd', name: 'Cape Town CBD' },
			{ slug: 'sea-point', name: 'Sea Point' }
		];

		it('turns "swedish massage in sandton under R700" into tag, area and max price', () => {
			const sq = parseQuery(
				'swedish massage in sandton under R700',
				withSwedish,
				{},
				config,
				areas
			);
			expect(sq.serviceTagIds).toEqual([SWEDISH_TAG]);
			expect(sq.areaSlug).toBe('sandton');
			expect(sq.priceMax).toBe(70_000);
			expect(sq.freeText).toBe('');
			expect(sq.appliedIntents.map((intent) => intent.label)).toEqual([
				'swedish',
				'Sandton',
				'Under R700'
			]);
			expect(sq.appliedIntents.every((intent) => intent.source === 'query')).toBe(true);
		});

		it.each([
			['below R500', null, 50_000],
			['less than r 450', null, 45_000],
			['up to 600 rand', null, 60_000],
			['max R1,200', null, 120_000],
			['from R300', 30_000, null],
			['at least R350', 35_000, null],
			['R400-R700', 40_000, 70_000],
			['between R700 and R400', 40_000, 70_000],
			['R400 to R700', 40_000, 70_000]
		])('parses price phrase %s', (phrase, min, max) => {
			const sq = parseQuery(`deep tissue ${phrase}`, lexicon, {}, config, areas);
			expect(sq.priceMin).toBe(min);
			expect(sq.priceMax).toBe(max);
			expect(sq.serviceTagIds).toEqual([DEEP_TISSUE_TAG]);
			expect(sq.freeText).toBe('');
		});

		it('does not read durations or bare numbers as prices', () => {
			const sq = parseQuery('deep tissue 60 min', lexicon, {}, config, areas);
			expect(sq.priceMin).toBeNull();
			expect(sq.priceMax).toBeNull();
			expect(sq.freeText).toBe('60 min');
		});

		it('matches multi-word area names and keeps only the first area', () => {
			const sq = parseQuery('near cape town cbd or sea point', lexicon, {}, config, areas);
			expect(sq.areaSlug).toBe('cape-town-cbd');
			expect(sq.freeText).toBe('sea point');
		});

		it('prefers lexicon phrases that start with a filler word', () => {
			const sq = parseQuery('swedish near me', withSwedish, {}, config, areas);
			expect(sq.nearMe).toBe(true);
			expect(sq.freeText).toBe('');
		});

		it('leaves unknown words as free text for ranking', () => {
			const sq = parseQuery('naledi in sandton', lexicon, {}, config, areas);
			expect(sq.areaSlug).toBe('sandton');
			expect(sq.freeText).toBe('naledi');
		});
	});
});
