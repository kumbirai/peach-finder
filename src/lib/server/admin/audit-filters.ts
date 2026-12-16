import type {
	ReadAuditLogOptions,
	RecentAuditQuery
} from '$lib/server/modules/platform-configuration';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const SAST_OFFSET_MS = 2 * 60 * 60 * 1000;

export type AuditPageFilters = {
	targetType: string;
	targetId: string;
	actorId: string;
	action: string;
	from: string;
	to: string;
	limit?: number;
	cursor?: string;
	invalidTargetId: boolean;
	invalidActorId: boolean;
	invalidFrom: boolean;
	invalidTo: boolean;
	useTargetLookup: boolean;
	fromDate: Date | null;
	toDate: Date | null;
};

function dayBound(isoDate: string, end: boolean): Date | null {
	if (!DAY_RE.test(isoDate)) return null;
	const clock = end ? 'T23:59:59.999+02:00' : 'T00:00:00.000+02:00';
	const date = new Date(`${isoDate}${clock}`);
	if (Number.isNaN(date.getTime())) return null;
	// V8 rolls impossible days forward (2026-02-31 -> 3 March) instead of rejecting them.
	const sastDay = new Date(date.getTime() + SAST_OFFSET_MS).toISOString().slice(0, 10);
	return sastDay === isoDate ? date : null;
}

function parseLimit(raw: string | null): number | undefined {
	if (!raw) return undefined;
	const limit = Number.parseInt(raw, 10);
	if (!Number.isFinite(limit)) return undefined;
	return Math.min(Math.max(1, limit), 50);
}

/** Shared query parsing for the audit page, the recent feed, and CSV export. */
export function parseAuditFilters(params: URLSearchParams): AuditPageFilters {
	const targetType = (params.get('targetType') ?? '').trim();
	const targetId = (params.get('targetId') ?? '').trim();
	const actorId = (params.get('actorId') ?? '').trim();
	const action = (params.get('action') ?? '').trim();
	const from = (params.get('from') ?? '').trim();
	const to = (params.get('to') ?? '').trim();
	const cursor = (params.get('cursor') ?? '').trim();
	const invalidTargetId = targetId.length > 0 && !UUID_RE.test(targetId);
	const invalidActorId = actorId.length > 0 && !UUID_RE.test(actorId);
	const fromDate = from ? dayBound(from, false) : null;
	const toDate = to ? dayBound(to, true) : null;
	const narrowedBeyondTarget = Boolean(actorId || action || from || to);
	const filters: AuditPageFilters = {
		targetType,
		targetId,
		actorId,
		action,
		from,
		to,
		invalidTargetId,
		invalidActorId,
		invalidFrom: from.length > 0 && fromDate == null,
		invalidTo: to.length > 0 && toDate == null,
		useTargetLookup: Boolean(targetType && targetId && !invalidTargetId && !narrowedBeyondTarget),
		fromDate,
		toDate
	};
	const limit = parseLimit(params.get('limit'));
	if (limit != null) filters.limit = limit;
	if (cursor) filters.cursor = cursor;
	return filters;
}

/** Target-log options with absent cursor and limit left off the object. */
export function targetAuditReadOptions(input: {
	limit: number | undefined;
	cursor: string | undefined;
}): ReadAuditLogOptions {
	const options: ReadAuditLogOptions = {};
	if (input.limit != null) options.limit = input.limit;
	if (input.cursor) options.cursor = input.cursor;
	return options;
}

/** Recent-feed query. Blank or invalid filters are omitted so optional fields stay absent. */
export function recentAuditQuery(
	filters: Pick<
		AuditPageFilters,
		'actorId' | 'action' | 'targetType' | 'targetId' | 'invalidTargetId' | 'fromDate' | 'toDate'
	>,
	input: { limit: number; cursor: string | undefined }
): RecentAuditQuery {
	const query: RecentAuditQuery = { limit: input.limit };
	if (filters.actorId) query.actorId = filters.actorId;
	if (filters.action) query.action = filters.action;
	if (filters.targetType) query.targetType = filters.targetType;
	if (filters.targetId && !filters.invalidTargetId) query.targetId = filters.targetId;
	if (filters.fromDate) query.from = filters.fromDate;
	if (filters.toDate) query.to = filters.toDate;
	if (input.cursor) query.cursor = input.cursor;
	return query;
}
