import { describe, expect, it } from 'vitest';
import { withTestDatabase } from '../../db/test-harness';
import {
	getActiveLexiconForSearch,
	listActiveSearchAreas,
	loadConfigCache,
	seedPlatform
} from '../platform-configuration';
import { seedCore } from '../../../../../scripts/seed-core';
import { runDiscoveryRouteSearch } from './index';
import { anonymousAuth } from '../../shared/auth-context';

describe('runDiscoveryRouteSearch area landing limits', () => {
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