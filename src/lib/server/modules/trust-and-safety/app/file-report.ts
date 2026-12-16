import type { Database, Transaction } from '../../../db';
import { publish } from '../../../shared/outbox';
import {
	newId,
	asId,
	type ProviderProfileId,
	type ReportId,
	type UserId
} from '../../../shared/ids';
import { asInstant } from '../../../shared/clock';
import type { DomainEvent } from '../../../shared/events';
import { Err, Ok, type Result, type UseCaseError } from '../../../shared/result';
import {
	isReportReason,
	isReportTargetType,
	type ReportReason,
	type ReportTargetType
} from '../domain/report-taxonomy';

function validationIssue(path: string, message: string): UseCaseError {
	return {
		kind: 'validation_failed',
		issues: [{ path, message }]
	};
}

export function createFileReport(dependencies: {
	isThreadParticipant: (db: Database, threadId: string, userId: UserId) => Promise<boolean>;
	profileExists: (db: Database, profileId: ProviderProfileId) => Promise<boolean>;
	insertReport: (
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
	) => Promise<void>;
}) {
	return async function fileReport(
		db: Database,
		input: {
			reporterId: UserId;
			targetType: string;
			targetId: string;
			reason: string;
			freeText?: string | null;
			now: Date;
			correlationId: string;
		}
	): Promise<Result<{ reportId: ReportId }, UseCaseError>> {
		if (!isReportTargetType(input.targetType)) {
			return Err(validationIssue('targetType', 'Choose a valid report target.'));
		}
		if (!isReportReason(input.reason)) {
			return Err(validationIssue('reason', 'Choose a valid reason.'));
		}

		const targetType = input.targetType as ReportTargetType;
		const reason = input.reason as ReportReason;
		const targetId = input.targetId;
		if (!targetId) {
			return Err(validationIssue('targetId', 'Choose what to report.'));
		}

		if (input.freeText && input.freeText.length > 2000) {
			return Err(validationIssue('freeText', 'Keep details under 2000 characters.'));
		}

		if (targetType === 'thread') {
			const allowed = await dependencies.isThreadParticipant(db, targetId, input.reporterId);
			if (!allowed) {
				return Err({ kind: 'not_found', resource: 'thread' });
			}
		}

		if (targetType === 'profile') {
			const exists = await dependencies.profileExists(db, asId<'ProviderProfileId'>(targetId));
			if (!exists) {
				return Err({ kind: 'not_found', resource: 'provider_profile' });
			}
		}

		const reportId = newId<'ReportId'>();

		await db.transaction(async (tx) => {
			await dependencies.insertReport(tx, {
				reportId,
				reporterId: input.reporterId,
				targetType,
				targetId,
				reason,
				freeText: input.freeText ?? null,
				now: input.now
			});

			const event: DomainEvent<
				'ReportFiled',
				{ reportId: string; reporterId: string; targetType: string; targetId: string }
			> = {
				eventId: newId<'OutboxEventId'>(),
				eventName: 'ReportFiled',
				version: 1,
				occurredAt: asInstant(input.now.toISOString()),
				correlationId: input.correlationId,
				payload: {
					reportId,
					reporterId: input.reporterId,
					targetType,
					targetId
				}
			};
			await publish(tx, event);
		});

		return Ok({ reportId });
	};
}
