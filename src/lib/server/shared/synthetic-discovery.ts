/** Playwright personas and UI-seed listings are for automated tests, not public discovery. */
export function syntheticDiscoveryProfilesAllowed(): boolean {
	return process.env.ALLOW_DEV_HELPERS === '1';
}

export const UI_SEED_DISPLAY_NAME_PREFIX = 'UI Seed';

/** Matches Playwright registration emails (`e2e-...@example.com`) without hiding SQL seed fixtures. */
export const E2E_DISCOVERY_EMAIL_PATTERN = '^e2e-';
