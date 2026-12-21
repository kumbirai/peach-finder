import { describe, expect, it } from 'vitest';
import { withTestDatabase } from '../../db/test-harness';
import {
	getActiveLexiconForSearch,
	listActiveSearchAreas,
	loadConfigCache,
	seedPlatform
} from '../platform-configuration';
import { seedCore } from '../../../../../scripts/seed-core';
import { canonicalizeNaturalLanguageDiscoveryUrl, runDiscoveryRouteSearch } from './index';
import { anonymousAuth } from '../../shared/auth-context';
import { readDiscoverySearchParams } from '$lib/search-url';

describe('runDiscoveryRouteSearch area landing limits', () => {
	it('keeps a single service search readable and shareable', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);
			const [lexicon, areas] = await Promise.all([
				getActiveLexiconForSearch(db),
				listActiveSearchAreas(db)
			]);
			const url = new URL('https://pf.local/?q=swedish');
			expect(
				canonicalizeNaturalLanguageDiscoveryUrl(
					url,
					readDiscoverySearchParams(url),
					lexicon,
					areas,
					(params) => `/?${params.toString()}`
				)
			).toBeNull();
			const result = await runDiscoveryRouteSearch(db, {
				url,
				auth: anonymousAuth('127.0.0.1'),
				lexicon,
				areas
			});
			expect(result.cards.length).toBeGreaterThan(0);
		});
	});
	it('offers available providers when a query has no matches', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);
			const [lexicon, areas] = await Promise.all([
				getActiveLexiconForSearch(db),
				listActiveSearchAreas(db)
			]);
			const result = await runDiscoveryRouteSearch(db, {
				url: new URL('https://pf.local/?q=zzzzqqq'),
				auth: anonymousAuth('127.0.0.1'),
				lexicon,
				areas
			});
			expect(result.cards).toHaveLength(0);
			expect(result.fallbackCards.length).toBeGreaterThan(0);
			expect(result.fallbackCards.length).toBeLessThanOrEqual(6);
			expect(result.fallbackCards.every((card) => card.availability.state === 'available')).toBe(
				true
			);
			expect(result.serviceSuggestions.length).toBeGreaterThan(0);
		});
	});

	it('honours limit on fixed-area discovery routes', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);

			const [lexicon, areas] = await Promise.all([
				getActiveLexiconForSearch(db),
				listActiveSearchAreas(db)
			]);
			const url = new URL('https://pf.local/massage-therapists/cape-town?available=1&limit=2');

			const result = await runDiscoveryRouteSearch(db, {
				url,
				auth: anonymousAuth('127.0.0.1'),
				lexicon,
				areas,
				fixedAreaSlug: 'cape-town'
			});

			expect(result.cards.length).toBeLessThanOrEqual(2);
			if (result.totalCount > 2) {
				expect(result.nextCursor).toBeTruthy();
			}
		});
	});
});
