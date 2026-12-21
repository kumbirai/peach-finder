import { describe, expect, it } from 'vitest';
import { withTestDatabase } from '../../db/test-harness';
import { seedPlatform, loadConfigCache } from '../platform-configuration';
import { seedCore } from '../../../../../scripts/seed-core';
import { listAreaSlugsWithPublicListings } from './index';

describe('listAreaSlugsWithPublicListings integration', () => {
	it('returns slugs for areas with discoverable profiles after core seed', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);

			const entries = await listAreaSlugsWithPublicListings(db);
			expect(entries.length).toBeGreaterThan(0);
			expect(entries.some((e) => e.slug === 'rosebank')).toBe(true);
			for (const entry of entries) {
				expect(entry.updatedAt).toBeInstanceOf(Date);
			}
		});
	});
});
