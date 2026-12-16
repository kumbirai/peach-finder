export type RenewalAvailability = {
	state: 'not_available' | 'available' | 'expiry_warned';
	expiresAt: string | null;
};

/**
 * The dashboard prompt belongs to the current window only (H-04).
 * A persisted expiry warning shows it even when the page is loaded before wall-clock
 * enters the reminder lead, which is how the availability tick proves the banner.
 * Once the window has ended, the prompt must not linger.
 */
export function renewalPromptFor(
	availability: RenewalAvailability,
	now: Date,
	reminderLeadMinutes: number
): { expiresAt: string } | null {
	if (availability.state === 'not_available' || !availability.expiresAt) return null;
	const expiresAtMs = new Date(availability.expiresAt).getTime();
	if (now.getTime() >= expiresAtMs) return null;
	if (availability.state === 'expiry_warned') return { expiresAt: availability.expiresAt };
	const leadMs = reminderLeadMinutes * 60_000;
	if (now.getTime() < expiresAtMs - leadMs) return null;
	return { expiresAt: availability.expiresAt };
}
