import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import {
	actOnReport,
	actionsForReportTarget,
	dismissReport,
	findOpenReport,
	getReportContext,
	getReportsQueueStats,
	listReportsQueuePage
} from '$lib/server/modules/trust-and-safety';
import {
	isReportReason,
	REPORT_REASON_LABELS,
	REPORT_REASONS
} from '$lib/server/modules/trust-and-safety/domain/report-taxonomy';
import type { Role } from '$lib/server/shared/auth-context';
import { asId } from '$lib/server/shared/ids';
import {
	MODERATION_ACTION_KINDS,
	type ModerationActionKind
} from '$lib/server/modules/trust-and-safety/domain/moderation-actions';

export const _requiredRole: Role = 'admin';

export const load: PageServerLoad = async ({ url }) => {
	const db = getDb();
	const now = new Date();
	const rawReason = url.searchParams.get('reason') ?? '';
	const reason = isReportReason(rawReason) ? rawReason : null;
	const sort = url.searchParams.get('sort') === 'newest' ? 'newest' : 'oldest';
	const [queuePage, stats] = await Promise.all([
		listReportsQueuePage(db, now, {
			page: Number(url.searchParams.get('page') ?? '1'),
			reason,
			sort
		}),
		getReportsQueueStats(db, now)
	]);
	// A deep link to act on a report shows that report even when it is on another page.
	const actReportId = url.searchParams.get('act');
	const pinned =
		actReportId && !queuePage.items.some((item) => item.reportId === actReportId)
			? await loadOpenReport(db, actReportId, now)
			: null;

	return {
		queue: pinned ? [pinned, ...queuePage.items] : queuePage.items,
		queueTotal: queuePage.total,
		page: queuePage.page,
		pageCount: queuePage.pageCount,
		filter: { reason, sort },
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

async function loadOpenReport(db: ReturnType<typeof getDb>, reportId: string, now: Date) {
	let id;
	try {
		id = asId<'ReportId'>(reportId);
	} catch {
		return null;
	}
	if (!(await findOpenReport(db, id))) return null;
	return getReportContext(db, id, now);
}

export const actions: Actions = {
	dismiss: async ({ request, locals }) => {
		const form = await request.formData();
		const reportId = String(form.get('reportId') ?? '');
		const note = String(form.get('note') ?? '').trim();
		if (!reportId) return fail(422, { message: 'Missing report.' });
		if (!note) return fail(422, { message: 'Enter a resolution note before dismissing.' });

		const result = await dismissReport(getDb(), {
			reportId: asId<'ReportId'>(reportId),
			adminId: locals.auth.userId!,
			note,
			idempotencyKey: request.headers.get('Idempotency-Key'),
			correlationId: locals.correlationId,
			now: new Date()
		});

		if (!result.ok) {
			return fail(422, { message: 'Could not dismiss this report.' });
		}

		return { dismissed: true, reportId };
	},
	act: async ({ request, locals }) => {
		const form = await request.formData();
		const reportId = String(form.get('reportId') ?? '');
		const action = String(form.get('action') ?? '') as ModerationActionKind;
		const reason = String(form.get('reason') ?? '').trim();
		if (!reportId) return fail(422, { message: 'Missing report.' });
		if (!action || !MODERATION_ACTION_KINDS.includes(action) || action === 'reinstate') {
			return fail(422, { message: 'Choose an action.' });
		}
		if (!reason) return fail(422, { message: 'Enter a reason for this moderation action.' });

		const result = await actOnReport(getDb(), {
			reportId: asId<'ReportId'>(reportId),
			adminId: locals.auth.userId!,
			action,
			reason,
			idempotencyKey: request.headers.get('Idempotency-Key'),
			correlationId: locals.correlationId,
			now: new Date()
		});

		if (!result.ok) {
			return fail(422, { message: 'Could not act on this report.' });
		}

		redirect(303, '/admin/reports');
	}
};
