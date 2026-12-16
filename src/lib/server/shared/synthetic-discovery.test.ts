import { afterEach, describe, expect, it } from 'vitest';
import {
	E2E_DISCOVERY_EMAIL_PATTERN,
	UI_SEED_DISPLAY_NAME_PREFIX,
	syntheticDiscoveryProfilesAllowed
} from './synthetic-discovery';

describe('synthetic discovery visibility', () => {
	const previous = process.env.ALLOW_DEV_HELPERS;

	afterEach(() => {
		if (previous === undefined) delete process.env.ALLOW_DEV_HELPERS;
		else process.env.ALLOW_DEV_HELPERS = previous;
	});

	it('allows synthetic profiles only when dev helpers are enabled', () => {
		delete process.env.ALLOW_DEV_HELPERS;
		expect(syntheticDiscoveryProfilesAllowed()).toBe(false);

		process.env.ALLOW_DEV_HELPERS = '1';
		expect(syntheticDiscoveryProfilesAllowed()).toBe(true);
	});

	it('documents stable exclusion markers for SQL', () => {
		expect(UI_SEED_DISPLAY_NAME_PREFIX).toBe('UI Seed');
		expect(E2E_DISCOVERY_EMAIL_PATTERN).toBe('^e2e-');
	});
});
