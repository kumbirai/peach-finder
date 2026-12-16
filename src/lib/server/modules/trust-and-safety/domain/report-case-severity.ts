import type { ReportReason } from './report-taxonomy';

export type ReportHistoryCounts = {
	open: number;
	dismissed: number;
	acted: number;
};

const REASON_WEIGHT: Record<ReportReason, number> = {
	safety_concern: 5,
	harassment: 4,
	fake_profile_photos: 3,
	spam_scam: 3,
	other: 1
};

/** Open reports on one target, scored so a pile of serious reports sorts above a single old note. */
export function reportCaseSeverity(reasons: ReportReason[], oldestAt: Date, now: Date): number {
	const weight = reasons.reduce((sum, reason) => sum + (REASON_WEIGHT[reason] ?? 1), 0);
	const ageDays = Math.max(0, now.getTime() - oldestAt.getTime()) / 86_400_000;
	return reasons.length * Math.max(weight, 1) * (1 + ageDays);
}
