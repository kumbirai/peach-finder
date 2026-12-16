import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { withTestDatabase } from '../../db/test-harness';
import { seedPlatform, loadConfigCache } from '../platform-configuration';
import { seedCore, SEED_CORE_PRIMARY_PROFILE_ID } from '../../../../../scripts/seed-core';
import { runSearch } from './app/search';
import { anonymousAuth } from '../../shared/auth-context';
import { searchProjection } from './infra/schema';
import { lexiconEntries } from '../platform-configuration/infra/schema';

async function activeLexicon(db: Parameters<typeof runSearch>[0]) {
	const lexicon = await db.select().from(lexiconEntries).where(eq(lexiconEntries.isActive, true));
	return lexicon.map((e) => ({ term: e.term, entryType: e.entryType, mapsTo: e.mapsTo }));
}

describe('PF-32 synthetic discovery profiles', () => {
	it('hides UI Seed display names unless ALLOW_DEV_HELPERS is set', async () => {
		const previous = process.env.ALLOW_DEV_HELPERS;
		delete process.env.ALLOW_DEV_HELPERS;
		try {
			await withTestDatabase(async (db) => {
				await seedPlatform(db);
				await loadConfigCache(db);
				await seedCore(db);

				await db
					.update(searchProjection)
					.set({ displayName: 'UI Seed Provider (fixture)' })
					.where(eq(searchProjection.providerProfileId, SEED_CORE_PRIMARY_PROFILE_ID));

				const lexicon = await activeLexicon(db);
				const viewer = anonymousAuth('127.0.0.1');
				const hidden = await runSearch(db, { lexicon }, viewer);
				expect(hidden.cards.some((card) => card.displayName.startsWith('UI Seed'))).toBe(false);

				process.env.ALLOW_DEV_HELPERS = '1';
				const visible = await runSearch(db, { lexicon }, viewer);
				expect(visible.cards.some((card) => card.displayName.startsWith('UI Seed'))).toBe(true);
			});
		} finally {
			if (previous === undefined) delete process.env.ALLOW_DEV_HELPERS;
			else process.env.ALLOW_DEV_HELPERS = previous;
		}
	});
});
