import { describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { withTestDatabase } from '../../db/test-harness';
import { seedPlatform, loadConfigCache, listActiveSearchAreas } from '../platform-configuration';
import { seedCore, SEED_CORE_PRIMARY_PROFILE_ID } from '../../../../../scripts/seed-core';
import { runSearch } from './app/search';
import { anonymousAuth } from '../../shared/auth-context';
import { lexiconEntries } from '../platform-configuration/infra/schema';

const DEEP_TISSUE_TAG = '01900000-0000-7000-8000-000000000201';

async function activeLexicon(db: Parameters<typeof runSearch>[0]) {
	const lexicon = await db.select().from(lexiconEntries).where(eq(lexiconEntries.isActive, true));
	return lexicon.map((e) => ({ term: e.term, entryType: e.entryType, mapsTo: e.mapsTo }));
}

describe('US-DISC-02 natural-language search integration', () => {
	it('TC-DISC-02a: BRD example queries resolve to sensible filtered sets', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);
			const lexicon = await activeLexicon(db);
			const viewer = anonymousAuth('127.0.0.1');

			const availableNow = await runSearch(
				db,
				{ q: 'Massage therapist available now', lexicon },
				viewer
			);
			expect(availableNow.cards.length).toBeGreaterThan(0);
			expect(availableNow.cards.every((c) => c.availability.state === 'available')).toBe(true);

			const deepTissueNear = await runSearch(
				db,
				{ q: 'Deep tissue massage near me', lexicon },
				viewer
			);
			expect(deepTissueNear.cards.length).toBeGreaterThan(0);
			expect(deepTissueNear.appliedIntents.some((i) => i.key === `tag:${DEEP_TISSUE_TAG}`)).toBe(
				true
			);
			expect(deepTissueNear.appliedIntents.some((i) => i.key === 'near')).toBe(true);

			const tonight = await runSearch(
				db,
				{ q: 'Massage therapist available tonight', lexicon },
				viewer
			);
			expect(tonight.cards.length).toBeGreaterThan(0);
			expect(tonight.cards.every((c) => c.availability.state === 'available')).toBe(true);

			const highlyRated = await runSearch(
				db,
				{ q: 'Highly rated massage therapist', lexicon },
				viewer
			);
			expect(highlyRated.cards.length).toBeGreaterThan(0);
			expect(
				highlyRated.cards.every((c) => {
					if ('state' in c.rating) return false;
					return c.rating.average >= 4.5 && c.rating.count >= 3;
				})
			).toBe(true);

			const zulu = await runSearch(db, { q: 'Massage therapist who speaks Zulu', lexicon }, viewer);
			const zuluSpeakers = new Set(['Thandi M.', 'Ayanda R.', 'Refilwe G.']);
			expect(zulu.cards.length).toBeGreaterThan(0);
			expect(zulu.cards.every((c) => zuluSpeakers.has(c.displayName))).toBe(true);
		});
	});

	it('finds an exact catalog service name on a listing without that tag', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);
			await db.execute(sql`
				UPDATE provider_profile.service SET name = 'Sports massage'
				WHERE provider_profile_id = ${SEED_CORE_PRIMARY_PROFILE_ID}::uuid
			`);

			const lexicon = await activeLexicon(db);
			const viewer = anonymousAuth('127.0.0.1');
			const results = await runSearch(db, { q: 'Sports massage', lexicon }, viewer);
			const sportsTag = results.appliedIntents.find((intent) => intent.key.startsWith('tag:'));
			expect(sportsTag).toBeDefined();
			expect(
				results.cards.some((card) => card.providerProfileId === SEED_CORE_PRIMARY_PROFILE_ID)
			).toBe(true);
			const canonical = await runSearch(db, { tag: [sportsTag!.key.slice(4)], lexicon }, viewer);
			expect(canonical.cards).toEqual(results.cards);
		});
	});

	it('TC-DISC-02b: identical ordering for two anonymous sessions', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);
			const lexicon = await activeLexicon(db);

			const a = await runSearch(
				db,
				{ q: 'Highly rated massage therapist', lexicon },
				anonymousAuth('10.0.0.1')
			);
			const b = await runSearch(
				db,
				{ q: 'Highly rated massage therapist', lexicon },
				anonymousAuth('10.0.0.2')
			);
			expect(a.cards.map((c) => c.providerProfileId)).toEqual(
				b.cards.map((c) => c.providerProfileId)
			);
		});
	});

	it('TC-DISC-02c: applied intents expose removable chip metadata', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);
			const lexicon = await activeLexicon(db);

			const result = await runSearch(
				db,
				{ q: 'Deep tissue massage near me', lexicon },
				anonymousAuth('127.0.0.1')
			);
			expect(result.appliedIntents.some((i) => i.key === `tag:${DEEP_TISSUE_TAG}`)).toBe(true);
			expect(result.appliedIntents.some((i) => i.key === 'near')).toBe(true);
			expect(result.appliedIntents.every((i) => i.label.length > 0)).toBe(true);
		});
	});

	it('ignores non-finite minRating instead of producing NaN filter chips', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);
			const lexicon = await activeLexicon(db);
			const viewer = anonymousAuth('127.0.0.1');

			const baseline = await runSearch(db, { lexicon }, viewer);
			const invalid = await runSearch(db, { lexicon, minRating: Number.NaN }, viewer);

			expect(invalid.appliedIntents.some((i) => i.key === 'rating')).toBe(false);
			expect(invalid.cards.map((c) => c.providerProfileId)).toEqual(
				baseline.cards.map((c) => c.providerProfileId)
			);
		});
	});

	it('B-01: a place and a price in the query become filters, not literal text', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);
			const lexicon = await activeLexicon(db);
			const areas = await listActiveSearchAreas(db);
			const viewer = anonymousAuth('127.0.0.1');

			const result = await runSearch(
				db,
				{ q: 'swedish massage in sandton under R700', lexicon, areas },
				viewer
			);

			expect(result.cards.length).toBeGreaterThan(0);
			expect(result.cards.map((card) => card.displayName)).toContain('Naledi S.');
			// Therapists within the local radius of Sandton lead; farther ones follow.
			const firstFar = result.cards.findIndex((card) => card.outsideLocalRadius);
			const local = firstFar === -1 ? result.cards : result.cards.slice(0, firstFar);
			expect(local.length).toBeGreaterThan(0);
			expect(result.cards.slice(local.length).every((card) => card.outsideLocalRadius)).toBe(true);
			expect(result.cards.every((card) => (card.priceFromCents ?? 0) <= 70_000)).toBe(true);
			expect(result.proximityLabel).toBe('Near Sandton');
			expect(result.totalCount).toBeGreaterThanOrEqual(result.cards.length);
			expect(result.appliedIntents.map((intent) => intent.key)).toEqual(
				expect.arrayContaining(['area:sandton', 'priceMax:70000'])
			);
		});
	});

	it('B-01: words left over after parsing rank results instead of excluding them', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);
			const lexicon = await activeLexicon(db);
			const viewer = anonymousAuth('127.0.0.1');

			const parsed = await runSearch(db, { q: 'swedish zzzunmatched', lexicon }, viewer);
			expect(parsed.cards.length).toBeGreaterThan(0);

			const canonicalResidue = await runSearch(
				db,
				{
					q: 'zzzunmatched',
					tag: ['01900000-0000-7000-8000-000000000202'],
					freeTextMode: 'rank',
					lexicon
				},
				viewer
			);
			expect(canonicalResidue.cards.map((card) => card.providerProfileId)).toEqual(
				parsed.cards.map((card) => card.providerProfileId)
			);

			const plainText = await runSearch(db, { q: 'zzzunmatched', lexicon }, viewer);
			expect(plainText.cards).toHaveLength(0);
			expect(plainText.totalCount).toBe(0);
		});
	});
});
