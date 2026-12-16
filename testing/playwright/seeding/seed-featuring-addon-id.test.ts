import { describe, expect, it } from 'vitest';
import { seedFeaturingAddonId } from '../../../scripts/seed-featuring-addon-id';

describe('seed featuring addon id', () => {
	it('derives a stable addon id from a seeded profile id', () => {
		expect(seedFeaturingAddonId('01900000-0000-7000-8000-000000000101')).toBe(
			'01900000-0000-7000-8000-00000000f101'
		);
		expect(seedFeaturingAddonId('01900000-0000-7000-8000-00000000010a')).toBe(
			'01900000-0000-7000-8000-00000000f10a'
		);
	});

	it('rejects a profile id that cannot supply a 3-hex suffix', () => {
		expect(() => seedFeaturingAddonId('not-a-profile')).toThrow(/not-a-profile/);
	});
});
