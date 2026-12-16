import { describe, expect, it } from 'vitest';
import { profilePhotoAccessibleName, profilePhotoLinkLabel } from './profile-photo-link-label';

describe('profile photo link name', () => {
	it('keeps a stable profile label while photos load', () => {
		expect(profilePhotoLinkLabel('Amara T.', true)).toBe("View Amara T.'s profile");
		expect(profilePhotoLinkLabel('Amara T.', false)).toBe("View Amara T.'s profile");
	});

	it('includes visible placeholder initials in the accessible name', () => {
		expect(profilePhotoAccessibleName('Lerato K.', 'LK')).toBe("View Lerato K.'s profile, LK");
		expect(profilePhotoAccessibleName('UI Seed Provider', 'UP')).toBe(
			"View UI Seed Provider's profile, UP"
		);
		expect(profilePhotoAccessibleName('Amara T.', 'AT')).toContain('AT');
	});
});
