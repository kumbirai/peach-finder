import { describe, expect, it } from 'vitest';
import { profilePhotoLinkLabel } from './profile-photo-link-label';

describe('profile photo link name', () => {
	it('keeps a stable profile label while photos load', () => {
		expect(profilePhotoLinkLabel('Amara T.', true)).toBe("View Amara T.'s profile");
		expect(profilePhotoLinkLabel('Amara T.', false)).toBe("View Amara T.'s profile");
	});
});
