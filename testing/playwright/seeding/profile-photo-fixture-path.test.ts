import { describe, expect, it } from 'vitest';
import { profilePhotoFixturePath } from '../../../scripts/profile-photo-fixture-path';

describe('profile photo fixture path', () => {
	it('resolves a committed JPEG from the repo root', () => {
		expect(profilePhotoFixturePath('studio-portrait')).toMatch(
			/testing\/playwright\/fixtures\/profile-photos\/studio-portrait\.jpg$/
		);
	});

	it('names the paths it tried when the fixture is missing', () => {
		expect(() => profilePhotoFixturePath('not-a-real-fixture')).toThrow(/not-a-real-fixture/);
	});
});
