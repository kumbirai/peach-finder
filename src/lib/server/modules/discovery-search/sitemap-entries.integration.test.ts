import { describe, expect, it } from 'vitest';
import { withTestDatabase } from '../../db/test-harness';
import { seedPlatform, loadConfigCache } from '../platform-configuration';
import { seedCore } from '../../../../../scripts/seed-core';
import { listPublicSitemapProfileEntries } from './index';

const LERATO_PROFILE_ID = '01900000-0000-7000-8000-000000000103';

describe('listPublicSitemapProfileEntries integration', () => {
	it('returns discoverable published profiles after core seed', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);

			const entries = await listPublicSitemapProfileEntries(db);
			expect(entries.length).toBeGreaterThanOrEqual(13);
			expect(entries.some((e) => e.providerProfileId === LERATO_PROFILE_ID)).toBe(true);
			for (const entry of entries) {
				expect(entry.updatedAt).toBeInstanceOf(Date);
			}
		});
	});
});
