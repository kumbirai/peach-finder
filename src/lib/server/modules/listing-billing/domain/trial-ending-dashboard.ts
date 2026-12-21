export type TrialEndingInApp = {
	id: string;
	title: string;
	body: string;
};

const REMINDER_DAYS = 3;

/** PF-19: surface unread trial reminders only while the free listing is in its reminder window. */
export function trialEndingDashboardNotification(
	billingState: string | null,
	trialEndsAtIso: string | null,
	notification: TrialEndingInApp | null,
	now: Date
): TrialEndingInApp | null {
	if (!notification || billingState !== 'free_listed' || !trialEndsAtIso) return null;

	const trialEndsAt = new Date(trialEndsAtIso);
	if (Number.isNaN(trialEndsAt.getTime()) || trialEndsAt <= now) return null;

	const horizon = new Date(now);
	horizon.setUTCDate(horizon.getUTCDate() + REMINDER_DAYS);
	if (trialEndsAt > horizon) return null;

	return notification;
}
