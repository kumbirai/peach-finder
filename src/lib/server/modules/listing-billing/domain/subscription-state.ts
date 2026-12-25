export type ListingState = 'building' | 'free_listed' | 'paid_listed' | 'grace' | 'unpublished';

export function addDaysUtc(from: Date, days: number): Date {
	const result = new Date(from);
	result.setUTCDate(result.getUTCDate() + days);
	return result;
}

export function addMonthsUtc(from: Date, months: number): Date {
	const result = new Date(from);
	result.setUTCMonth(result.getUTCMonth() + months);
	return result;
}

export function graceEndsAt(now: Date, gracePeriodDays: number): Date {
	return addDaysUtc(now, gracePeriodDays);
}

export function dayInGrace(graceEndsAt: Date, gracePeriodDays: number, now: Date): number {
	const graceStart = addDaysUtc(graceEndsAt, -gracePeriodDays);
	const msPerDay = 24 * 60 * 60 * 1000;
	return Math.floor((now.getTime() - graceStart.getTime()) / msPerDay) + 1;
}

/** True when free or paid cover has already ended, so a failed renewal may enter grace. */
export function listingCoverHasEnded(input: {
	state: string;
	trialEndsAt: Date | null;
	currentPeriodEndsAt: Date | null;
	now: Date;
}): boolean {
	if (input.state === 'free_listed') {
		return Boolean(input.trialEndsAt && input.trialEndsAt.getTime() < input.now.getTime());
	}
	if (input.state === 'paid_listed') {
		return Boolean(
			input.currentPeriodEndsAt && input.currentPeriodEndsAt.getTime() < input.now.getTime()
		);
	}
	return false;
}

export function graceHasExpired(graceEndsAt: Date | null, now: Date): boolean {
	return Boolean(graceEndsAt && graceEndsAt.getTime() < now.getTime());
}

/** Active featuring with no end date is treated as due, so a stuck row cannot stay featured forever. */
export function featuringCoverHasEnded(currentPeriodEndsAt: Date | null, now: Date): boolean {
	return !currentPeriodEndsAt || currentPeriodEndsAt.getTime() < now.getTime();
}
