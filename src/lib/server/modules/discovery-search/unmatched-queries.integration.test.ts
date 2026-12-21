import { describe, expect, it } from 'vitest';
import { withTestDatabase } from '../../db/test-harness';
import { anonymousAuth } from '../../shared/auth-context';
import { seedCore } from '../../../../../scripts/seed-core';
import {
	getActiveLexiconForSearch,
	listActiveSearchAreas,
	loadConfigCache,
	seedPlatform
} from '../platform-configuration';
import { runDiscoveryRouteSearch } from './app/route-search';
import {
	listUnmatchedQueries,
	normalizedUnmatchedQuery,
	pruneUnmatchedQueries,
	recordUnmatchedQuery
} from './infra/unmatched-queries';

describe('unmatched search demand', () => {
	it('records only meaningful unmatched terms, aggregates repeats, and still provides fallback cards', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);
			const lexicon = await getActiveLexiconForSearch(db);
			const areas = await listActiveSearchAreas(db);
			const search = (q: string) =>
				runDiscoveryRouteSearch(db, {
					url: new URL(`http://localhost/?q=${encodeURIComponent(q)}`),
					auth: anonymousAuth('127.0.0.1'),
					lexicon,
					areas
				});

			const first = await search('Hot   Stone');
			expect(first.totalCount).toBe(0);
			expect(first.fallbackCards.length).toBeGreaterThan(0);
			await search('hot stone');
			await search('swedish');
			const demand = await listUnmatchedQueries(db);
			expect(demand.find((row) => row.query === 'hot stone')?.searches).toBe(2);
			expect(demand.some((row) => row.query === 'swedish')).toBe(false);
			const old = new Date();
			old.setUTCDate(old.getUTCDate() - 91);
			await recordUnmatchedQuery(db, 'old demand', old);
			expect(await pruneUnmatchedQueries(db)).toBe(1);
		});
	});

	it('does not retain likely contact information or oversized searches', () => {
		expect(normalizedUnmatchedQuery('someone@example.com')).toBeNull();
		expect(normalizedUnmatchedQuery('+27 82 123 4001')).toBeNull();
		expect(normalizedUnmatchedQuery('x'.repeat(121))).toBeNull();
	});
});
