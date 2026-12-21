import { describe, expect, it } from 'vitest';
import { matchesGlob, requiredEnvMessage } from './seed.config';

describe('live UI seeding guard', () => {
	it('refuses E2E_LIVE=0', () => {
		const prev = process.env.E2E_LIVE;
		process.env.E2E_LIVE = '0';
		expect(requiredEnvMessage()).toMatch(/live UI/i);
		process.env.E2E_LIVE = prev;
	});
});

describe('SEED_ONLY glob', () => {
	it('matches persona keys with * and exact names', () => {
		expect(matchesGlob('ui-provider-available', 'ui-provider-available')).toBe(true);
		expect(matchesGlob('ui-provider-available', 'ui-provider-*')).toBe(true);
		expect(matchesGlob('ui-seeker', 'ui-provider*')).toBe(false);
	});
});
