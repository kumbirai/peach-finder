import type { Transaction } from '../../../db';
import type { ReportId, UserId } from '../../../shared/ids';
import type { ReportReason, ReportTargetType } from '../domain/report-taxonomy';
import { reports } from './schema';

export async function insertReport(
	tx: Transaction,
	input: {
		reportId: ReportId;
		reporterId: UserId;
		targetType: ReportTargetType;
		targetId: string;
		reason: ReportReason;
		freeText: string | null;
		now: Date;
	}
): Promise<void> {
	await tx.insert(reports).values({
		id: input.reportId,
		reporterId: input.reporterId,
		targetType: input.targetType,
		targetId: input.targetId,
		reason: input.reason,
		freeText: input.freeText,
		status: 'open',
		createdAt: input.now
	});
}
