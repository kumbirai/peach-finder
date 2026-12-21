import type { Database } from '../src/lib/server/db';
import { eq, inArray, or, sql } from 'drizzle-orm';
import { seedCore, SEED_CORE_PRIMARY_PROFILE_ID } from './seed-core';
import { seedSafe02BlockHistoryFixture } from './seed-blocking';
import { users } from '../src/lib/server/modules/identity-and-access/infra/schema';
import {
	blockCache,
	messages,
	threads
} from '../src/lib/server/modules/direct-messaging/infra/schema';
import { blockedPair } from '../src/lib/server/modules/discovery-search/infra/schema';
import { blocks } from '../src/lib/server/modules/trust-and-safety/infra/schema';
import { notifBlockCache } from '../src/lib/server/modules/user-notifications/infra/schema';
import { reviews } from '../src/lib/server/modules/provider-reviews/infra/schema';
import { recomputeRatingAggregate } from '../src/lib/server/modules/provider-reviews/infra/rating-aggregate';
import { asId } from '../src/lib/server/shared/ids';
import { hashPassword } from '../src/lib/server/modules/identity-and-access/infra/password-hash';
export * from './seed-reviews-constants';
import {
	SEED_REV_ELIGIBLE_SEEKER_EMAIL,
	SEED_REV_ELIGIBLE_SEEKER_ID,
	SEED_REV_ELIGIBLE_THREAD_ID,
	SEED_REV_EXISTING_SEEKER_EMAIL,
	SEED_REV_EXISTING_REVIEW_ID,
	SEED_REV_EXISTING_SEEKER_ID,
	SEED_REV_EXISTING_THREAD_ID,
	SEED_REV_INELIGIBLE_SEEKER_EMAIL,
	SEED_REV_INELIGIBLE_SEEKER_ID,
	SEED_REV_INELIGIBLE_SEEKER_PASSWORD,
	SEED_REV_INELIGIBLE_THREAD_ID,
	SEED_REV_PROVIDER_EMAIL,
	SEED_REV_PROVIDER_OWNER_ID,
	SEED_REV_PROVIDER_PROFILE_ID
} from './seed-reviews-constants';

const HOUR_MS = 60 * 60 * 1000;

async function clearBlocksForReviewFixtures(db: Database): Promise<void> {
	const partyIds = [
		SEED_REV_PROVIDER_OWNER_ID,
		SEED_REV_INELIGIBLE_SEEKER_ID,
		SEED_REV_ELIGIBLE_SEEKER_ID,
		SEED_REV_EXISTING_SEEKER_ID
	];
	for (const userId of partyIds) {
		await db
			.delete(notifBlockCache)
			.where(or(eq(notifBlockCache.blockerId, userId), eq(notifBlockCache.blockedId, userId)));
		await db
			.delete(blockCache)
			.where(or(eq(blockCache.blockerId, userId), eq(blockCache.blockedId, userId)));
		await db
			.delete(blockedPair)
			.where(or(eq(blockedPair.blockerId, userId), eq(blockedPair.blockedId, userId)));
		await db.delete(blocks).where(or(eq(blocks.blockerId, userId), eq(blocks.blockedId, userId)));
	}
}

export async function seedReviews(db: Database): Promise<void> {
	await seedCore(db);

	const now = new Date();
	const ineligibleCreatedAt = new Date(now.getTime() - 12 * HOUR_MS);
	const eligibleCreatedAt = new Date(now.getTime() - 48 * HOUR_MS);
	const existingCreatedAt = new Date(now.getTime() - 72 * HOUR_MS);

	const passwordHash = await hashPassword(SEED_REV_INELIGIBLE_SEEKER_PASSWORD);

	const seekers = [
		{
			id: SEED_REV_INELIGIBLE_SEEKER_ID,
			email: SEED_REV_INELIGIBLE_SEEKER_EMAIL,
			displayName: 'Ineligible Reviewer'
		},
		{
			id: SEED_REV_ELIGIBLE_SEEKER_ID,
			email: SEED_REV_ELIGIBLE_SEEKER_EMAIL,
			displayName: 'Eligible Reviewer'
		},
		{
			id: SEED_REV_EXISTING_SEEKER_ID,
			email: SEED_REV_EXISTING_SEEKER_EMAIL,
			displayName: 'Existing Reviewer'
		}
	];

	for (const seeker of seekers) {
		await db
			.insert(users)
			.values({
				id: seeker.id,
				displayName: seeker.displayName,
				email: seeker.email,
				emailVerifiedAt: new Date('2026-08-01T10:00:00Z'),
				passwordHash,
				status: 'active'
			})
			.onConflictDoUpdate({
				target: users.id,
				set: {
					displayName: seeker.displayName,
					email: seeker.email,
					emailVerifiedAt: new Date('2026-08-01T10:00:00Z'),
					passwordHash,
					status: 'active'
				}
			});
	}

	await db
		.update(users)
		.set({
			email: SEED_REV_PROVIDER_EMAIL,
			emailVerifiedAt: new Date('2026-08-01T10:00:00Z'),
			passwordHash,
			status: 'active'
		})
		.where(eq(users.id, SEED_REV_PROVIDER_OWNER_ID));

	await db.delete(reviews).where(eq(reviews.providerProfileId, SEED_REV_PROVIDER_PROFILE_ID));

	const revProfileThreads = await db
		.select({ id: threads.id })
		.from(threads)
		.where(eq(threads.providerProfileId, SEED_REV_PROVIDER_PROFILE_ID));
	const revThreadIds = revProfileThreads.map((row) => row.id);
	if (revThreadIds.length > 0) {
		await db.delete(messages).where(inArray(messages.threadId, revThreadIds));
	}

	await db.delete(threads).where(eq(threads.providerProfileId, SEED_REV_PROVIDER_PROFILE_ID));

	await db.insert(threads).values([
		{
			id: SEED_REV_INELIGIBLE_THREAD_ID,
			seekerId: SEED_REV_INELIGIBLE_SEEKER_ID,
			providerProfileId: SEED_REV_PROVIDER_PROFILE_ID,
			createdAt: ineligibleCreatedAt,
			lastActivityAt: ineligibleCreatedAt
		},
		{
			id: SEED_REV_ELIGIBLE_THREAD_ID,
			seekerId: SEED_REV_ELIGIBLE_SEEKER_ID,
			providerProfileId: SEED_REV_PROVIDER_PROFILE_ID,
			createdAt: eligibleCreatedAt,
			lastActivityAt: eligibleCreatedAt
		},
		{
			id: SEED_REV_EXISTING_THREAD_ID,
			seekerId: SEED_REV_EXISTING_SEEKER_ID,
			providerProfileId: SEED_REV_PROVIDER_PROFILE_ID,
			createdAt: existingCreatedAt,
			lastActivityAt: existingCreatedAt
		}
	]);

	await db.insert(reviews).values({
		id: SEED_REV_EXISTING_REVIEW_ID,
		providerProfileId: SEED_REV_PROVIDER_PROFILE_ID,
		reviewerId: SEED_REV_EXISTING_SEEKER_ID,
		rating: 4,
		body: 'Already reviewed this provider.',
		createdAt: existingCreatedAt
	});

	await db.transaction(async (tx) => {
		await recomputeRatingAggregate(
			tx,
			asId<'ProviderProfileId'>(SEED_REV_PROVIDER_PROFILE_ID),
			'seed-reviews',
			now
		);
	});

	await db.execute(sql`
		delete from shared.rate_limit_bucket
		where bucket_key like 'review_submit:account:%'
	`);

	await seedSafe02BlockHistoryFixture(db);
	await clearBlocksForReviewFixtures(db);

	await db.transaction(async (tx) => {
		await recomputeRatingAggregate(
			tx,
			asId<'ProviderProfileId'>(SEED_CORE_PRIMARY_PROFILE_ID),
			'seed-reviews-safe02',
			now
		);
	});
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const { getDb, closeDb } = await import('../src/lib/server/db');
	const { seedPlatform, loadConfigCache } =
		await import('../src/lib/server/modules/platform-configuration');
	const db = getDb();
	await seedPlatform(db);
	await loadConfigCache(db);
	await seedReviews(db);
	await closeDb();
	console.info('seed-reviews complete');
}
