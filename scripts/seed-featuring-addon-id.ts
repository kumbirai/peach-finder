/** Stable featuring-addon id derived from a seeded provider profile id. */
export function seedFeaturingAddonId(profileId: string): string {
	const suffix = profileId.slice(-3);
	if (!/^[0-9a-f]{3}$/i.test(suffix)) {
		throw new Error(`Profile id ${profileId} has no 3-hex suffix for a featuring addon id.`);
	}
	return `01900000-0000-7000-8000-00000000f${suffix.toLowerCase()}`;
}
