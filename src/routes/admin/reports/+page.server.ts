import { randomUUID } from 'node:crypto';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import {
	actOnReport,
	actionsForReportTarget,
	dismissReport,
	findOpenReportCaseByMember,
	getReportsQueueStats,
	listOpenReportCases
} from '$lib/server/modules/trust-and-safety';
import {
	isReportReason,
	REPORT_REASON_LABELS,
	REPORT_REASONS
} from '$lib/server/modules/trust-and-safety/domain/report-taxonomy';
import type { Role } from '$lib/server/shared/auth-context';
import { asId, InvalidIdError } from '$lib/server/shared/ids';
import {
	MODERATION_ACTION_KINDS,
	type ModerationActionKind
} from '$lib/server/modules/trust-and-safety/domain/moderation-actions';
import { moderationActionTitle } from '$lib/admin/moderation-copy';

export const _requiredRole: Role = 'admin';

function sortParam(raw: string | null): 'oldest' | 'newest' | 'severity' {
	if (raw === 'newest' || raw === 'severity') return raw;
	return 'oldest';
}

export const load: PageServerLoad = async ({ url }) => {
	const db = getDb();
	const now = new Date();
	const rawReason = url.searchParams.get('reason') ?? '';
	const reason = isReportReason(rawReason) ? rawReason : null;
	const sort = sortParam(url.searchParams.get('sort'));
	const search = (url.searchParams.get('q') ?? '').trim();
	const [queuePage, stats] = await Promise.all([
		listOpenReportCases(db, now, {
			page: Number(url.searchParams.get('page') ?? '1'),
			reason,
			sort,
			search
		}),
		getReportsQueueStats(db, now)
	]);

	const actReportId = url.searchParams.get('act');
	const visible = queuePage.cases.some(
		(item) =>
			item.primaryReportId === actReportId ||
			item.members.some((member) => member.reportId === actReportId)
	);
	let pinned = null;
	if (actReportId && !visible) {
		try {
			pinned = await findOpenReportCaseByMember(db, asId<'ReportId'>(actReportId), now);
		} catch (error) {
			if (!(error instanceof InvalidIdError)) throw error;
		}
	}

	return {
		cases: pinned ? [pinned, ...queuePage.cases] : queuePage.cases,
		totalCases: queuePage.totalCases,
		totalReports: queuePage.totalReports,
		page: queuePage.page,
		pageCount: queuePage.pageCount,
		filter: { reason, sort, search },
		reasonOptions: REPORT_REASONS.map((value) => ({ value, label: REPORT_REASON_LABELS[value] })),
		stats,
		moderationActions: MODERATION_ACTION_KINDS,
		actionsByTarget: {
			photo: actionsForReportTarget('photo'),
			review: actionsForReportTarget('review'),
			profile: actionsForReportTarget('profile'),
			thread: actionsForReportTarget('thread')
		},
		actReportId
	};
};

function parseReportId(raw: string) {
	try {
		return { ok: true as const, id: asId<'ReportId'>(raw) };
	} catch (error) {
		if (error instanceof InvalidIdError) return { ok: false as const };
		throw error;
	}
}

export const actions: Actions = {
	bulkDismiss: async ({ request, locals }) => {
		const form = await request.formData();
		const rawIds = [...new Set(form.getAll('reportId').map(String))];
		const note = String(form.get('note') ?? '').trim();
		if (rawIds.length === 0 || rawIds.length > 25 || !note || note.length > 2000) {
			return fail(422, { message: 'Select up to 25 report cases and enter a resolution note.' });
		}
		const parsed = rawIds.map(parseReportId);
		if (parsed.some((item) => !item.ok))
			return fail(422, { message: 'One selected report is invalid.' });
		const db = getDb();
		const now = new Date();
		const ids = new Set<string>();
		for (const item of parsed) {
			if (!item.ok) continue;
			const reportCase = await findOpenReportCaseByMember(db, item.id, now);
			if (!reportCase) continue;
			for (const member of reportCase.members) ids.add(member.reportId);
		}
		let dismissed = 0;
		for (const id of ids) {
			const result = await dismissReport(db, {
				reportId: asId<'ReportId'>(id),
				adminId: locals.auth.userId!,
				note,
				idempotencyKey: null,
				correlationId: locals.correlationId,
				now
			});
			if (result.ok) dismissed += 1;
			else if (result.error.kind !== 'not_found')
				return fail(422, { message: 'Could not dismiss all selected reports.' });
		}
		return {
			message: dismissed
				? `Dismissed ${dismissed} ${dismissed === 1 ? 'report' : 'reports'}.`
				: 'Selected reports are no longer open.'
		};
	},
	dismiss: async ({ request, locals }) => {
		const form = await request.formData();
		const rawId = String(form.get('reportId') ?? '');
		const note = String(form.get('note') ?? '');
		const parsed = parseReportId(rawId);
		const fieldErrors: Record<string, string> = {};
		if (!parsed.ok) fieldErrors.reportId = 'That report is not open.';
		if (!note.trim()) fieldErrors.note = 'Enter a resolution note before dismissing.';
		if (!parsed.ok || Object.keys(fieldErrors).length > 0) {
			return fail(422, {
				message: fieldErrors.note ?? fieldErrors.reportId,
				fieldErrors,
				reportId: rawId,
				note
			});
		}

		const db = getDb();
		const now = new Date();
		const reportCase =
			form.get('resolveSiblings') === 'on'
				? await findOpenReportCaseByMember(db, parsed.id, now)
				: null;
		const ids = reportCase ? reportCase.members.map((member) => member.reportId) : [parsed.id];
		const key = request.headers.get('Idempotency-Key') ?? randomUUID();
		let dismissedCount = 0;
		for (const reportId of ids) {
			const result = await dismissReport(db, {
				reportId,
				adminId: locals.auth.userId!,
				note: note.trim(),
				idempotencyKey: key,
				correlationId: locals.correlationId,
				now
			});
			if (result.ok) {
				dismissedCount += 1;
			} else if (result.error.kind !== 'not_found') {
				return fail(422, {
					message: 'Could not dismiss this report.',
					fieldErrors: {},
					reportId: rawId,
					note
				});
			}
		}
		if (dismissedCount === 0) {
			return fail(409, {
				message: 'That report is no longer open.',
				fieldErrors: {},
				reportId: rawId,
				note
			});
		}
		const who = reportCase?.reportedPartyDisplayName ?? 'this report';
		return {
			dismissed: true,
			reportId: rawId,
			message: `Dismissed the open report${dismissedCount === 1 ? '' : 's'} for ${who}.`
		};
	},
	act: async ({ request, locals }) => {
		const form = await request.formData();
		const rawId = String(form.get('reportId') ?? '');
		const action = String(form.get('action') ?? '');
		const reason = String(form.get('reason') ?? '');
		const parsed = parseReportId(rawId);
		const fieldErrors: Record<string, string> = {};
		if (!parsed.ok) fieldErrors.reportId = 'That report is not open.';
		if (
			!action ||
			!MODERATION_ACTION_KINDS.includes(action as ModerationActionKind) ||
			action === 'reinstate'
		) {
			fieldErrors.action = 'Choose an action.';
		}
		if (!reason.trim()) fieldErrors.reason = 'Enter a reason for this moderation action.';
		if (!parsed.ok || Object.keys(fieldErrors).length > 0) {
			return fail(422, {
				message: fieldErrors.reason ?? fieldErrors.action ?? fieldErrors.reportId,
				fieldErrors,
				reportId: rawId,
				action,
				reason
			});
		}

		const db = getDb();
		const now = new Date();
		const reportCase = await findOpenReportCaseByMember(db, parsed.id, now);
		if (!reportCase) {
			return fail(422, {
				message: 'That report is not open.',
				fieldErrors: { reportId: 'That report is not open.' },
				reportId: rawId,
				action,
				reason
			});
		}
		const ids =
			form.get('resolveSiblings') === 'on'
				? reportCase.members.map((member) => member.reportId)
				: [parsed.id];
		const key = request.headers.get('Idempotency-Key') ?? randomUUID();
		const kind = action as ModerationActionKind;
		for (const reportId of ids) {
			const result = await actOnReport(db, {
				reportId,
				adminId: locals.auth.userId!,
				action: kind,
				reason: reason.trim(),
				idempotencyKey: key,
				correlationId: locals.correlationId,
				now
			});
			if (!result.ok && result.error.kind !== 'not_found') {
				return fail(422, {
					message: 'Could not act on this report.',
					fieldErrors: {},
					reportId: rawId,
					action,
					reason
				});
			}
		}
		return {
			acted: true,
			reportId: rawId,
			action: kind,
			message: `${moderationActionTitle(kind)} recorded for ${reportCase.reportedPartyDisplayName}.`
		};
	}
};
