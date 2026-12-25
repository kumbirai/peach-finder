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
