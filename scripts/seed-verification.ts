import sharp from 'sharp';
import { and, eq, notInArray, sql } from 'drizzle-orm';
import type { Database } from '../src/lib/server/db';
import { seedCore } from './seed-core';
import { seedPlatform, loadConfigCache } from '../src/lib/server/modules/platform-configuration';
import { storeIdentityDoc } from '../src/lib/server/modules/media-processing';
import { photos } from '../src/lib/server/modules/media-processing/infra/schema';
import { writeFinalObject } from '../src/lib/server/modules/media-processing/infra/storage';
import { searchProjection } from '../src/lib/server/modules/discovery-search/infra/schema';
import {
	badgeState,
	providerBadges,
	verificationCases
} from '../src/lib/server/modules/trust-and-safety/infra/schema';
import { providerProfiles } from '../src/lib/server/modules/provider-profile/infra/schema';
import type { PhotoId, UserId } from '../src/lib/server/shared/ids';
import {
	SEED_VERIF_NEW_ID_PHOTO_ID,
	SEED_VERIF_NEW_SELFIE_PHOTO_ID,
	SEED_VERIF_OLD_ID_PHOTO_ID,
	SEED_VERIF_OLD_SELFIE_PHOTO_ID,
	SEED_VERIF_PENDING_NEW_CASE_ID,
	SEED_VERIF_PENDING_NEW_OWNER_ID,
	SEED_VERIF_PENDING_NEW_PROFILE_ID,
	SEED_VERIF_PENDING_OLD_CASE_ID,
	SEED_VERIF_PENDING_OLD_OWNER_ID,
	SEED_VERIF_PENDING_OLD_PROFILE_ID
} from './seed-verification-constants';
import { SEED_DUAL_ROLE_PROFILE_ID } from './seed-core';

export {
	SEED_VERIF_PENDING_OLD_CASE_ID,
	SEED_VERIF_PENDING_NEW_CASE_ID,
	SEED_VERIF_PENDING_OLD_PROFILE_ID,
	SEED_VERIF_PENDING_NEW_PROFILE_ID,
	SEED_VERIF_PENDING_OLD_OWNER_ID,
	SEED_VERIF_PENDING_NEW_OWNER_ID
} from './seed-verification-constants';

function sampleIdentitySvg(kind: 'id' | 'selfie'): string {
	if (kind === 'selfie') {
		return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="800">
			<rect width="100%" height="100%" fill="#d9cfc3"/>
			<circle cx="320" cy="280" r="120" fill="#c4a484"/>
			<ellipse cx="320" cy="620" rx="180" ry="160" fill="#8d6e63"/>
			<text x="40" y="60" font-family="sans-serif" font-size="42" font-weight="700" fill="#a5432b">SAMPLE</text>
			<text x="40" y="760" font-family="sans-serif" font-size="22" fill="#2b2622">Not a real person</text>
		</svg>`;
	}
	return `<svg xmlns="http://www.w3.org/2000/svg" width="856" height="540">
		<rect width="100%" height="100%" fill="#f4efe8"/>
		<rect x="36" y="36" width="220" height="280" rx="8" fill="#c4b8a8"/>
		<text x="280" y="90" font-family="sans-serif" font-size="28" fill="#2b2622">REPUBLIC OF SAMPLE</text>
		<text x="280" y="150" font-family="sans-serif" font-size="42" font-weight="700" fill="#a5432b">SAMPLE</text>
		<text x="280" y="210" font-family="sans-serif" font-size="26" fill="#2b2622">Name: SAMPLE PERSON</text>
		<text x="280" y="260" font-family="sans-serif" font-size="26" fill="#2b2622">Expires: 01 JAN 2030</text>
		<text x="36" y="500" font-family="sans-serif" font-size="22" fill="#5c564f">Not a real identity document</text>
	</svg>`;
}

async function identityDocFixture(kind: 'id' | 'selfie'): Promise<Buffer> {
	return sharp(Buffer.from(sampleIdentitySvg(kind)))
		.jpeg({ quality: 90 })
		.toBuffer();
}

async function ensureIdentityDoc(
	db: Database,
	photoId: PhotoId,
	ownerId: UserId,
	submittedAt: Date,
	kind: 'id' | 'selfie'
): Promise<PhotoId> {
	const jpeg = await identityDocFixture(kind);
	const existing = await db
		.select({ id: photos.id, objectKey: photos.objectKey })
		.from(photos)
		.where(eq(photos.id, photoId))
		.limit(1);
	if (existing[0]?.objectKey) {
		await writeFinalObject(existing[0].objectKey, jpeg);
		return photoId;
	}
	if (existing[0]) return photoId;

	const stored = await storeIdentityDoc(db, ownerId, jpeg, submittedAt, photoId);
	if (!stored.ok) throw new Error(`seed-verification: failed to store ${photoId}`);
	return stored.value.photoId;
}

async function seedPendingCase(
	db: Database,
	input: {
		caseId: string;
		profileId: string;
		ownerId: string;
		idPhotoId: PhotoId;
		selfiePhotoId: PhotoId;
		submittedAt: Date;
	}
): Promise<string[]> {
	const ownerId = input.ownerId as UserId;
	const idPhotoId = await ensureIdentityDoc(db, input.idPhotoId, ownerId, input.submittedAt, 'id');
	const selfiePhotoId = await ensureIdentityDoc(
		db,
		input.selfiePhotoId,
		ownerId,
		input.submittedAt,
		'selfie'
	);
	const docPhotoIds = [idPhotoId, selfiePhotoId];

	await db
		.insert(verificationCases)
		.values({
			id: input.caseId,
			providerProfileId: input.profileId,
			status: 'pending',
			docPhotoIds,
			submittedAt: input.submittedAt
		})
		.onConflictDoUpdate({
			target: verificationCases.id,
			set: {
				status: 'pending',
				docPhotoIds,
				submittedAt: input.submittedAt,
				decidedAt: null,
				decidedBy: null,
				decisionReason: null
			}
		});

	return docPhotoIds;
}

/** Clears identity-verified badge state so repeatable E2E runs start from pending/unverified. */
async function resetVerificationBadgeForE2e(
	db: Database,
	profileId: string,
	now: Date
): Promise<void> {
	await db
		.update(badgeState)
		.set({
			identityVerified: false,
			identityVerifiedSince: null,
			suppressed: false,
			suppressedReason: null,
			updatedAt: now
		})
		.where(eq(badgeState.providerProfileId, profileId));

	await db
		.update(searchProjection)
		.set({ badgeIdentityVerified: false, updatedAt: now })
		.where(eq(searchProjection.providerProfileId, profileId));

	await db
		.delete(providerBadges)
		.where(
			and(
				eq(providerBadges.providerProfileId, profileId),
				eq(providerBadges.badge, 'identity_verified')
			)
		);
}

/** Providers in each identity-verification state for admin queue + E2E flows. */
export async function seedVerification(db: Database): Promise<void> {
	await seedCore(db);

	const now = new Date('2026-09-06T12:00:00.000Z');

	for (const profileId of [
		SEED_VERIF_PENDING_OLD_PROFILE_ID,
		SEED_VERIF_PENDING_NEW_PROFILE_ID,
		'01900000-0000-7000-8000-000000000102',
		SEED_DUAL_ROLE_PROFILE_ID
	]) {
		await db
			.update(providerProfiles)
			.set({
				publishState: 'published',
				unpublishReason: null,
				updatedAt: now
			})
			.where(eq(providerProfiles.id, profileId));
	}

	await db
		.delete(verificationCases)
		.where(eq(verificationCases.providerProfileId, SEED_DUAL_ROLE_PROFILE_ID));

	await db
		.delete(verificationCases)
		.where(
			and(
				eq(verificationCases.status, 'pending'),
				notInArray(verificationCases.id, [
					SEED_VERIF_PENDING_OLD_CASE_ID,
					SEED_VERIF_PENDING_NEW_CASE_ID
				])
			)
		);

	for (const profileId of [
		SEED_VERIF_PENDING_OLD_PROFILE_ID,
		SEED_VERIF_PENDING_NEW_PROFILE_ID,
		SEED_DUAL_ROLE_PROFILE_ID
	]) {
		await resetVerificationBadgeForE2e(db, profileId, now);
	}

	await db.execute(sql`
		delete from shared.rate_limit_bucket
		where bucket_key like 'verification_submit:account:%'
	`);

	await seedPendingCase(db, {
		caseId: SEED_VERIF_PENDING_OLD_CASE_ID,
		profileId: SEED_VERIF_PENDING_OLD_PROFILE_ID,
		ownerId: SEED_VERIF_PENDING_OLD_OWNER_ID,
		idPhotoId: SEED_VERIF_OLD_ID_PHOTO_ID as PhotoId,
		selfiePhotoId: SEED_VERIF_OLD_SELFIE_PHOTO_ID as PhotoId,
		submittedAt: new Date('2026-09-03T10:00:00.000Z')
	});

	await seedPendingCase(db, {
		caseId: SEED_VERIF_PENDING_NEW_CASE_ID,
		profileId: SEED_VERIF_PENDING_NEW_PROFILE_ID,
		ownerId: SEED_VERIF_PENDING_NEW_OWNER_ID,
		idPhotoId: SEED_VERIF_NEW_ID_PHOTO_ID as PhotoId,
		selfiePhotoId: SEED_VERIF_NEW_SELFIE_PHOTO_ID as PhotoId,
		submittedAt: new Date('2026-09-05T10:00:00.000Z')
	});

	await db
		.insert(verificationCases)
		.values({
			id: '01900000-0000-7000-8000-00000000d103',
			providerProfileId: '01900000-0000-7000-8000-000000000102',
			status: 'rejected',
			docPhotoIds: [],
			submittedAt: new Date('2026-08-20T10:00:00.000Z'),
			decidedAt: new Date('2026-08-21T10:00:00.000Z'),
			decidedBy: '01900000-0000-7000-8000-000000000097',
			decisionReason: 'ID photo was too blurry to verify.'
		})
		.onConflictDoNothing();

	await db
		.update(badgeState)
		.set({
			suppressed: true,
			suppressedReason: 'Identity details changed — badge hidden pending re-review.',
			updatedAt: now
		})
		.where(eq(badgeState.providerProfileId, '01900000-0000-7000-8000-000000000102'));
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const { getDb, closeDb } = await import('../src/lib/server/db');
	const db = getDb();
	await seedPlatform(db);
	await loadConfigCache(db);
	await seedVerification(db);
	await closeDb();
	console.info('seed-verification complete');
}
