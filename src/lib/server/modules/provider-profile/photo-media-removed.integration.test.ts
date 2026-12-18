import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { withTestDatabase } from '../../db/test-harness';
import { seedPlatform, loadConfigCache } from '../platform-configuration';
import { seedCore } from '../../../../../scripts/seed-core';
import { asInstant } from '../../shared/clock';
import { newId } from '../../shared/ids';
import { outbox } from '../../shared/schema';
import { providerPhotos } from './infra/schema';
import { handleMediaRemoved } from './infra/subscriptions';

const AMARA_PROFILE = '01900000-0000-7000-8000-000000000101';
const AMARA_PHOTO = '01900000-0000-7000-8000-000000000301';
const NEXT_PHOTO = '01900000-0000-7000-8000-000000000311';

describe('MediaRemoved gallery prune', () => {
	it('promotes the next gallery photo and publishes PhotoRemoved with the profile id', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);

			const now = new Date('2026-09-06T12:00:00.000Z');
			const event = {
				eventId: newId<'OutboxEventId'>(),
				eventName: 'MediaRemoved' as const,
				version: 1 as const,
				occurredAt: asInstant(now.toISOString()),
				correlationId: 'corr-media-removed',
				payload: { photoId: AMARA_PHOTO }
			};
			await handleMediaRemoved(db, event);
			await handleMediaRemoved(db, event);

			const gallery = await db
				.select()
				.from(providerPhotos)
				.where(eq(providerPhotos.providerProfileId, AMARA_PROFILE));
			expect(gallery.map((row) => row.photoId)).not.toContain(AMARA_PHOTO);
			expect(gallery.find((row) => row.photoId === NEXT_PHOTO)?.isPrimary).toBe(true);
			expect(gallery.filter((row) => row.isPrimary)).toHaveLength(1);

			const removed = await db.select().from(outbox).where(eq(outbox.eventName, 'PhotoRemoved'));
			const matching = removed.filter((row) => {
				const payload = row.payload as { photoId?: string; providerProfileId?: string };
				return payload.photoId === AMARA_PHOTO && payload.providerProfileId === AMARA_PROFILE;
			});
			expect(matching).toHaveLength(1);
		});
	});
});
