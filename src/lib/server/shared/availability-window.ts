export function availabilityCutoff(now: Date, expiryMinutes: number): Date {
	return new Date(now.getTime() - expiryMinutes * 60_000);
}

/**
 * Defends read models (search cards, public profiles) against a lagging or
 * missed availability-expiry sweep: a persisted 'available' state is only
 * trusted while its window (setAt + expiryMinutes) hasn't actually lapsed,
 * so a stale projection row can't keep showing "Available now" indefinitely.
 */
export function effectiveAvailabilityState(
	persistedState: 'available' | 'not_available',
	setAt: Date | null,
	now: Date,
	expiryMinutes: number
): 'available' | 'not_available' {
	if (persistedState !== 'available' || !setAt) return 'not_available';
	return setAt > availabilityCutoff(now, expiryMinutes) ? 'available' : 'not_available';
}
