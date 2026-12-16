import { matchesGlob, seedOnlyGlob } from './seed.config';
import type { SeedPersonaSpec } from './types';

export const PERSONA_MATRIX: SeedPersonaSpec[] = [
	{
		key: 'ui-provider-available',
		role: 'provider',
		displayName: 'UI Seed Provider',
		password: 'password123',
		photos: ['courtyard-portrait', 'practice-room', 'equipment-detail']
	},
	{
		key: 'ui-provider-recovery',
		role: 'provider',
		displayName: 'UI Seed Recovery Coach',
		password: 'password123',
		photos: ['recovery-coach-portrait', 'mobility-studio', 'recovery-tools']
	},
	{
		key: 'ui-provider-wellness',
		role: 'provider',
		displayName: 'UI Seed Wellness Practitioner',
		password: 'password123',
		photos: ['wellness-practitioner-portrait', 'wellness-treatment-room', 'wellness-towel-detail']
	},
	{
		key: 'ui-seeker',
		role: 'seeker',
		displayName: 'UI Seed Seeker',
		password: 'password123'
	}
];

export function selectedPersonas(): SeedPersonaSpec[] {
	const glob = seedOnlyGlob();
	if (!glob) return PERSONA_MATRIX;
	return PERSONA_MATRIX.filter((spec) => matchesGlob(spec.key, glob));
}
