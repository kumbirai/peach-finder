export type BadgeProjectionSource = {
	identityVerified: boolean;
	activeThisWeek: boolean;
};

/**
 * Search cards copy the current badge display. A late BadgeGranted must not
 * show an identity badge that is already suppressed.
 */
export function projectedBadgeFlag(badge: string, source: BadgeProjectionSource): boolean | null {
	if (badge === 'identity_verified') return source.identityVerified;
	if (badge === 'active_this_week') return source.activeThisWeek;
	return null;
}
