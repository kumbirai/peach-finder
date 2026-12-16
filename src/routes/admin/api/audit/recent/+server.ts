import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/server/db';
import { parseAuditFilters, recentAuditQuery } from '$lib/server/admin/audit-filters';
import {
	isValidAuditCursor,
	listRecentAuditEntries
} from '$lib/server/modules/platform-configuration';
import type { Role } from '$lib/server/shared/auth-context';
import { success } from '$lib/server/shared/api';

export const _requiredRole: Role = 'admin';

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
					message: 'Check the target, the actor, and the date range.',
					fields: []
				}
			},
			{ status: 422 }
		);
	}
	if (filters.cursor && !isValidAuditCursor(filters.cursor)) {
		return json(
			{
				error: {
					code: 'VALIDATION_FAILED',
					message: 'Please fix the highlighted fields.',
					fields: [{ path: 'cursor', message: 'Invalid cursor.' }]
				}
			},
			{ status: 422 }
		);
	}

	const result = await listRecentAuditEntries(
		getDb(),
		recentAuditQuery(filters, { limit: filters.limit ?? 50, cursor: filters.cursor })
	);
	return json(success(result.entries, { nextCursor: result.nextCursor }));
};
