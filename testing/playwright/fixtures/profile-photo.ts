import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export type ProfilePhotoFixture =
	| 'courtyard-portrait'
	| 'studio-portrait'
	| 'window-portrait'
	| 'outdoor-portrait'
	| 'practice-room'
	| 'equipment-detail'
	| 'recovery-coach-portrait'
	| 'mobility-studio'
	| 'recovery-tools'
	| 'wellness-practitioner-portrait'
	| 'wellness-treatment-room'
	| 'wellness-towel-detail';

export async function profilePhotoFixture(photo: ProfilePhotoFixture) {
	const name = `${photo}.jpg`;
	const buffer = await readFile(join(__dirname, 'profile-photos', name));
	return { name, mimeType: 'image/jpeg', buffer };
}
