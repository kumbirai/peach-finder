import { describe, expect, it } from 'vitest';
import { projectedBadgeFlag } from './projected-badge-flag';

describe('projectedBadgeFlag', () => {
	it('keeps a suppressed identity badge off the search card', () => {
		expect(
			projectedBadgeFlag('identity_verified', {
				identityVerified: false,
				activeThisWeek: true
			})
		).toBe(false);
	});

	it('shows an identity badge that is verified and not suppressed', () => {
		expect(
			projectedBadgeFlag('identity_verified', {
				identityVerified: true,
				activeThisWeek: false
			})
		).toBe(true);
	});

	it('copies the current active-this-week flag', () => {
		expect(
			projectedBadgeFlag('active_this_week', {
				identityVerified: true,
				activeThisWeek: false
			})
		).toBe(false);
		expect(
			projectedBadgeFlag('active_this_week', {
				identityVerified: false,
				activeThisWeek: true
			})
		).toBe(true);
	});

	it('ignores badges the search card does not store', () => {
		expect(
			projectedBadgeFlag('highly_rated', {
				identityVerified: true,
				activeThisWeek: true
			})
		).toBeNull();
	});
});
