import { describe, expect, it } from 'vitest';
import { withTestDatabase } from '../db/test-harness';
import {
	seedCore,
	SEED_CORE_PRIMARY_PROFILE_ID,
	SEED_DUAL_ROLE_EMAIL
} from '../../../../scripts/seed-core';
import { seedPlatform, loadConfigCache } from '../modules/platform-configuration';
import { providerProfiles } from '../modules/provider-profile/infra/schema';
import { searchProjection } from '../modules/discovery-search/infra/schema';
import { ratingAggregate, reviews } from '../modules/provider-reviews/infra/schema';
import { users } from '../modules/identity-and-access/infra/schema';
import { eq } from 'drizzle-orm';

describe('stakeholder demo seed', () => {
	it('keeps portraits distinct, review counts honest, and test personas out', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db, { demo: true });

			const profiles = await db.select({ id: providerProfiles.id }).from(providerProfiles);
			expect(profiles).toHaveLength(6);
			const cards = await db
				.select({ photoUrl: searchProjection.photoPrimaryUrl })
				.from(searchProjection);
			expect(cards).toHaveLength(6);
			expect(cards.every((card) => Boolean(card.photoUrl))).toBe(true);
			expect(new Set(cards.map((card) => card.photoUrl)).size).toBe(6);

			const syntheticUser = await db
				.select()
				.from(users)
				.where(eq(users.email, SEED_DUAL_ROLE_EMAIL));
			expect(syntheticUser).toHaveLength(0);
			const publicReviews = await db.select().from(reviews);
			expect(publicReviews).toHaveLength(6);
			expect(publicReviews.every((review) => !/seed|test|blocking/i.test(review.body ?? ''))).toBe(
				true
			);
			const aggregate = await db
				.select()
				.from(ratingAggregate)
				.where(eq(ratingAggregate.providerProfileId, SEED_CORE_PRIMARY_PROFILE_ID));
			expect(aggregate[0]?.count).toBe(publicReviews.length);
		});
	});
});
