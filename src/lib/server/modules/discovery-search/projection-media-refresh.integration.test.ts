import { describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { withTestDatabase } from '../../db/test-harness';
import { seedPlatform, loadConfigCache } from '../platform-configuration';
import { seedCore } from '../../../../../scripts/seed-core';
import {
	refreshSearchProjection,
	refreshSearchProjectionForGalleryPhoto
} from './infra/projection-handlers';

const AMARA_PROFILE = '01900000-0000-7000-8000-000000000101';
const AMARA_PHOTO = '01900000-0000-7000-8000-000000000301';
const UNKNOWN_PHOTO = '01900000-0000-7000-8000-0000000003ff';

async function introExtract(
	db: Parameters<typeof refreshSearchProjectionForGalleryPhoto>[0],
	profileId: string
): Promise<string> {
	const rows = await db.execute<{ intro_extract: string }>(sql`
		select intro_extract
		from discovery_search.search_projection
		where provider_profile_id = ${profileId}::uuid
	`);
	return (rows as unknown as Array<{ intro_extract: string }>)[0]?.intro_extract ?? '';
}

describe('gallery photo projection refresh', () => {
	it('does not send a profile lookup when the profile id is missing', async () => {
		await withTestDatabase(async (db) => {
			await expect(
				db.transaction(async (tx) => {
					await refreshSearchProjection(tx, undefined as never, new Date());
				})
			).resolves.toBeUndefined();
		});
	});

	it('refreshes a published profile from its gallery photo and ignores other photos', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);

			await db.execute(sql`
				update discovery_search.search_projection
				set intro_extract = ''
				where provider_profile_id = ${AMARA_PROFILE}::uuid
			`);

			await refreshSearchProjectionForGalleryPhoto(db, UNKNOWN_PHOTO, new Date());
			expect(await introExtract(db, AMARA_PROFILE)).toBe('');

			await refreshSearchProjectionForGalleryPhoto(db, AMARA_PHOTO, new Date());
			expect(await introExtract(db, AMARA_PROFILE)).toContain('Deep tissue specialist');
		});
	});
});
