import { readFile } from 'node:fs/promises';
import { eq, sql } from 'drizzle-orm';
import { profilePhotoFixturePath } from './profile-photo-fixture-path';
import type { Database } from '../src/lib/server/db';
import { encodeVariants } from '../src/lib/server/modules/media-processing/infra/process-photo';
import { photos, photoVariants } from '../src/lib/server/modules/media-processing/infra/schema';
import {
	mediaPublicUrl,
	sha256,
	writeFinalObject
} from '../src/lib/server/modules/media-processing/infra/storage';
import { providerPhotos } from '../src/lib/server/modules/provider-profile/infra/schema';
import type { ProfilePhotoFixture } from '../testing/playwright/fixtures/profile-photo';

export async function seedProfilePhoto(
	db: Database,
	provider: { userId: string; profileId: string },
	photo: {
		photoId: string;
		providerPhotoId: string;
		fixture: ProfilePhotoFixture;
		sortOrder: number;
	}
): Promise<string | null> {
	const source = await readFile(profilePhotoFixturePath(photo.fixture));
	const directory = `${photo.photoId}/${sha256(source).slice(0, 16)}`;
	const variants = (await encodeVariants(source)).filter(
		(variant) => variant.mimeType === 'image/webp'
	);
	const rows = await Promise.all(
		variants.map(async ({ kind, bytes, width, height }) => {
			const key = `${directory}/${kind}.webp`;
			await writeFinalObject(key, bytes);
			return {
				photoId: photo.photoId,
				variant: `${kind}_webp`,
				url: mediaPublicUrl(key),
				width,
				height
			};
		})
	);
	const cardKey = `${directory}/card_640.webp`;
	const media = {
		status: 'ready',
		objectKey: cardKey,
		mimeType: 'image/webp',
		sizeBytes: source.length
	};

	return db.transaction(async (tx) => {
		await tx
			.insert(photos)
			.values({
				id: photo.photoId,
				ownerId: provider.userId,
				contentHash: `seed-${photo.photoId}`,
				...media
			})
			.onConflictDoUpdate({ target: photos.id, set: media });
		await tx
			.insert(photoVariants)
			.values(rows)
			.onConflictDoUpdate({
				target: [photoVariants.photoId, photoVariants.variant],
				set: { url: sql`excluded.url`, width: sql`excluded.width`, height: sql`excluded.height` }
			});
		await tx
			.insert(providerPhotos)
			.values({
				id: photo.providerPhotoId,
				providerProfileId: provider.profileId,
				photoId: photo.photoId,
				status: 'ready',
				sortOrder: photo.sortOrder,
				isPrimary: photo.sortOrder === 0
			})
			.onConflictDoNothing();
		const [attached] = await tx
			.select({ isPrimary: providerPhotos.isPrimary, status: providerPhotos.status })
			.from(providerPhotos)
			.where(eq(providerPhotos.id, photo.providerPhotoId));
		return attached?.isPrimary && attached.status === 'ready' ? mediaPublicUrl(cardKey) : null;
	});
}
