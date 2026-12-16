import { existsSync } from 'node:fs';
import path from 'node:path';

/** JPEG committed under testing/playwright/fixtures/profile-photos. */
export function profilePhotoFixturePath(fixture: string): string {
	const fileName = `${fixture}.jpg`;
	const candidates = [
		path.resolve(process.cwd(), 'testing/playwright/fixtures/profile-photos', fileName),
		path.resolve(process.cwd(), 'fixtures/profile-photos', fileName)
	];
	const found = candidates.find((candidate) => existsSync(candidate));
	if (!found) {
		throw new Error(
			`Profile photo fixture "${fixture}" was not found. Looked in ${candidates.join(', ')}.`
		);
	}
	return found;
}
