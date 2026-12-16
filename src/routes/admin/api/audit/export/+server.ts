import { json, type RequestHandler } from '@sveltejs/kit';
import { auditEntriesToCsv } from '$lib/admin/audit-csv';
import { getDb } from '$lib/server/db';
import {
	parseAuditFilters,
	recentAuditQuery,
	targetAuditReadOptions
} from '$lib/server/admin/audit-filters';
import {
	listRecentAuditEntries,
	readAuditLog,
	type AuditLogEntryDto
} from '$lib/server/modules/platform-configuration';
import type { Role } from '$lib/server/shared/auth-context';

export const _requiredRole: Role = 'admin';

const EXPORT_PAGE = 50;
const EXPORT_CAP = 1000;

export const GET: RequestHandler = async ({ url }) => {
	const filters = parseAuditFilters(url.searchParams);
	if (
		filters.invalidTargetId ||
		filters.invalidActorId ||
		filters.invalidFrom ||
		filters.invalidTo
	) {
		return json(
			{
				error: {
					code: 'VALIDATION_FAILED',
					message: 'Fix the audit filters before downloading.',
					fields: []
				}
			},
			{ status: 422 }
		);
	}

	const db = getDb();
	const entries: AuditLogEntryDto[] = [];
	let cursor: string | undefined;
	while (entries.length < EXPORT_CAP) {
		const page = filters.useTargetLookup
			? await readAuditLog(
					db,
					{ targetType: filters.targetType, targetId: filters.targetId },
					targetAuditReadOptions({ limit: EXPORT_PAGE, cursor })
				)
			: await listRecentAuditEntries(db, recentAuditQuery(filters, { limit: EXPORT_PAGE, cursor }));
		entries.push(...page.entries);
		if (!page.nextCursor || page.entries.length === 0) break;
		cursor = page.nextCursor;
	}

	const csv = auditEntriesToCsv(entries.slice(0, EXPORT_CAP));
	return new Response(csv, {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': 'attachment; filename="peach-finder-audit.csv"'
		}
	});
};
