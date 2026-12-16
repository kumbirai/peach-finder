import type { PageServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import {
	parseAuditFilters,
	recentAuditQuery,
	targetAuditReadOptions
} from '$lib/server/admin/audit-filters';
import {
	isValidAuditCursor,
	listRecentAuditEntries,
	readAuditLog,
	type AuditLogEntryDto
} from '$lib/server/modules/platform-configuration';
import type { Role } from '$lib/server/shared/auth-context';

export const _requiredRole: Role = 'admin';

const TARGET_TYPE_OPTIONS = [
	{ value: 'user', label: 'User account' },
	{ value: 'provider_profile', label: 'Provider profile' },
	{ value: 'verification_case', label: 'Verification case' },
	{ value: 'report', label: 'Report' },
	{ value: 'platform_config', label: 'Platform config' },
	{ value: 'photo', label: 'Photo' },
	{ value: 'review', label: 'Review' }
] as const;

export const load: PageServerLoad = async ({ url }) => {
	const filters = parseAuditFilters(url.searchParams);
	const blocked =
		filters.invalidTargetId ||
		filters.invalidActorId ||
		filters.invalidFrom ||
		filters.invalidTo ||
		(Boolean(filters.cursor) && !isValidAuditCursor(filters.cursor ?? ''));

	if (blocked) {
		return {
			filters,
			targetTypeOptions: TARGET_TYPE_OPTIONS,
			entries: [] as AuditLogEntryDto[],
			nextCursor: null as string | null,
			mode: filters.useTargetLookup ? ('target' as const) : ('recent' as const)
		};
	}

	const db = getDb();
	if (filters.useTargetLookup) {
		const result = await readAuditLog(
			db,
			{ targetType: filters.targetType, targetId: filters.targetId },
			targetAuditReadOptions({ limit: filters.limit, cursor: filters.cursor })
		);
		return {
			filters,
			targetTypeOptions: TARGET_TYPE_OPTIONS,
			entries: result.entries,
			nextCursor: result.nextCursor,
			mode: 'target' as const
		};
	}

	const result = await listRecentAuditEntries(
		db,
		recentAuditQuery(filters, { limit: filters.limit ?? 50, cursor: filters.cursor })
	);
	return {
		filters,
		targetTypeOptions: TARGET_TYPE_OPTIONS,
		entries: result.entries,
		nextCursor: result.nextCursor,
		mode: 'recent' as const
	};
};
