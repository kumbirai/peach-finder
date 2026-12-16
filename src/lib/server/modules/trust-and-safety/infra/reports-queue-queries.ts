import { and, asc, count, desc, eq, ne, lt } from 'drizzle-orm';
import type { Database } from '../../../db';
import { anonymousAuth } from '../../../shared/auth-context';
import { getDisplayIdentity } from '../../identity-and-access';
import { listThreadMessagesForReport } from '../../direct-messaging';
import { getPhotoOwner } from '../../media-processing';
import {
	getProfileOwnerDisplayName,
	getOwnedProfileIdDb,
	getPublicProfile
} from '../../provider-profile';
import type { PublicProfile } from '../../provider-profile';
import { getReviewReportContext } from '../../provider-reviews';
import type { ProviderProfileId, ReportId, UserId } from '../../../shared/ids';
import { asId } from '../../../shared/ids';
import {
	REPORT_REASON_LABELS,
	type ReportReason,
	type ReportTargetType
} from '../domain/report-taxonomy';
import { reportCaseKey } from '../domain/report-case-key';
import { historySummaryLabel } from '../domain/report-history-summary';
import { keepReportCasesForReason } from '../domain/report-case-filter';
import { reportCaseSeverity } from '../domain/report-case-severity';
import { formatQueueAge, isQueueAgeOverdue, queueAgeHours } from '../domain/queue-age';
import { moderationActions, reports } from './schema';

export type ReportHistoryItem = {
	reportId: ReportId;
	reason: ReportReason;
	reasonLabel: string;
	status: 'open' | 'dismissed' | 'acted';
	createdAt: string;
};

export type ThreadMessageContext = {
	senderId: string;
	senderDisplayName: string;
	body: string;
	sentAt: string;
	isReporter: boolean;
};

export type ReviewReportContext = {
	rating: number;
	body: string | null;
	replyBody: string | null;
	providerDisplayName: string;
};

export type PhotoReportContext = {
	photoId: string;
	ownerDisplayName: string;
};

export type ReportQueueItem = {
	reportId: ReportId;
	reporterId: UserId;
	reporterDisplayName: string;
	reportedPartyDisplayName: string;
	targetType: ReportTargetType;
	targetId: string;
	targetLabel: string;
	reason: ReportReason;
	reasonLabel: string;
	freeText: string | null;
	createdAt: string;
	queueAgeLabel: string;
	overdue: boolean;
	historySummary: string;
	priorReports: ReportHistoryItem[];
	/** The review row is gone, so the admin cannot read the text that was reported. */
	reviewRemoved?: boolean;
	threadMessages?: ThreadMessageContext[];
	profile?: PublicProfile;
	review?: ReviewReportContext;
	photo?: PhotoReportContext;
};

export type ReportsQueueStats = {
	openCount: number;
	avgAgeHours: number | null;
	maxAgeHours: number | null;
	overdueCount: number;
};

export async function getReportReporterId(
	db: Database,
	reportId: ReportId
): Promise<UserId | null> {
	const rows = await db
		.select({ reporterId: reports.reporterId })
		.from(reports)
		.where(eq(reports.id, reportId))
		.limit(1);
	return (rows[0]?.reporterId as UserId | undefined) ?? null;
}

export async function reportMatchesThread(
	db: Database,
	reportId: ReportId,
	threadId: string
): Promise<boolean> {
	const rows = await db
		.select({ id: reports.id })
		.from(reports)
		.where(
			and(
				eq(reports.id, reportId),
				eq(reports.targetType, 'thread'),
				eq(reports.targetId, threadId)
			)
		)
		.limit(1);
	return rows.length > 0;
}

function historySummary(prior: ReportHistoryItem[]): string {
	return historySummaryLabel(prior.map((item) => item.status));
}

async function loadPriorReports(
	db: Database,
	targetType: string,
	targetId: string,
	currentReportId: string,
	currentCreatedAt: Date
): Promise<ReportHistoryItem[]> {
	const rows = await db
		.select()
		.from(reports)
		.where(
			and(
				eq(reports.targetType, targetType),
				eq(reports.targetId, targetId),
				ne(reports.id, currentReportId),
				lt(reports.createdAt, currentCreatedAt)
			)
		)
		.orderBy(asc(reports.createdAt));

	return rows.map((row) => ({
		reportId: row.id as ReportId,
		reason: row.reason as ReportReason,
		reasonLabel: REPORT_REASON_LABELS[row.reason as ReportReason],
		status: row.status as 'open' | 'dismissed' | 'acted',
		createdAt: row.createdAt.toISOString()
	}));
}

async function resolveReportedParty(
	db: Database,
	targetType: ReportTargetType,
	targetId: string,
	reporterId: UserId
): Promise<{
	displayName: string;
	providerProfileId?: ProviderProfileId;
	reviewRemoved?: boolean;
}> {
	switch (targetType) {
		case 'profile': {
			const name = await getProfileOwnerDisplayName(db, asId<'ProviderProfileId'>(targetId));
			return { displayName: name, providerProfileId: asId<'ProviderProfileId'>(targetId) };
		}
		case 'thread': {
			const { getThreadForReport } = await import('../../direct-messaging');
			const thread = await getThreadForReport(db, asId<'ThreadId'>(targetId));
			if (!thread) return { displayName: 'Unknown party' };
			const otherId =
				thread.participantIds.find((id) => id !== reporterId) ?? thread.participantIds[0]!;
			const identity = await getDisplayIdentity(db, otherId);
			return { displayName: identity.displayName };
		}
		case 'review': {
			const review = await getReviewReportContext(db, asId<'ReviewId'>(targetId));
			const profileId = review?.providerProfileId;
			if (!profileId) return { displayName: 'Removed review', reviewRemoved: true };
			return {
				displayName: await getProfileOwnerDisplayName(db, asId<'ProviderProfileId'>(profileId)),
				providerProfileId: asId<'ProviderProfileId'>(profileId)
			};
		}
		case 'photo': {
			const ownerId = await getPhotoOwner(db, asId<'PhotoId'>(targetId));
			if (!ownerId) return { displayName: 'Unknown owner' };
			const identity = await getDisplayIdentity(db, ownerId);
			const profileId = await getOwnedProfileIdDb(db, ownerId);
			if (profileId) {
				return { displayName: identity.displayName, providerProfileId: profileId };
			}
			return { displayName: identity.displayName };
		}
		default:
			return { displayName: 'Unknown party' };
	}
}

function targetLabel(
	targetType: ReportTargetType,
	reportedPartyDisplayName: string,
	reviewRemoved = false
): string {
	switch (targetType) {
		case 'profile':
			return `${reportedPartyDisplayName}'s profile`;
		case 'thread':
			return 'Message thread';
		case 'review':
			return reviewRemoved
				? 'A review that was removed'
				: `A review on ${reportedPartyDisplayName}'s profile`;
		case 'photo':
			return `A photo on ${reportedPartyDisplayName}'s profile`;
		default:
			return 'unknown target';
	}
}

async function loadContentInContext(
	db: Database,
	row: typeof reports.$inferSelect
): Promise<{
	threadMessages?: ThreadMessageContext[];
	profile?: PublicProfile;
	review?: ReviewReportContext;
	photo?: PhotoReportContext;
	reviewRemoved?: boolean;
}> {
	const targetType = row.targetType as ReportTargetType;
	const reportId = row.id as ReportId;

	if (targetType === 'thread') {
		const messages = await listThreadMessagesForReport(
			db,
			asId<'ThreadId'>(row.targetId),
			reportId
		);
		if (messages.ok) {
			return {
				threadMessages: messages.value.map((message) => ({
					senderId: message.senderId,
					senderDisplayName: message.senderDisplayName,
					body: message.body,
					sentAt: message.sentAt,
					isReporter: message.senderId === row.reporterId
				}))
			};
		}
		return {};
	}

	if (targetType === 'profile') {
		const profile = await getPublicProfile(
			db,
			asId<'ProviderProfileId'>(row.targetId),
			anonymousAuth('127.0.0.1'),
			{ requirePublished: false }
		);
		if (profile.ok) return { profile: profile.value };
		return {};
	}

	if (targetType === 'review') {
		const review = await getReviewReportContext(db, asId<'ReviewId'>(row.targetId));
		if (!review) return { reviewRemoved: true };
		return {
			review: {
				rating: review.rating,
				body: review.body,
				replyBody: review.replyBody,
				providerDisplayName: await getProfileOwnerDisplayName(
					db,
					asId<'ProviderProfileId'>(review.providerProfileId)
				)
			}
		};
	}

	if (targetType === 'photo') {
		const ownerId = await getPhotoOwner(db, asId<'PhotoId'>(row.targetId));
		if (!ownerId) return {};
		const identity = await getDisplayIdentity(db, ownerId);
		return {
			photo: {
				photoId: row.targetId,
				ownerDisplayName: identity.displayName
			}
		};
	}

	return {};
}

async function mapReportRow(
	db: Database,
	row: typeof reports.$inferSelect,
	now: Date
): Promise<ReportQueueItem> {
	const reporterId = row.reporterId as UserId;
	const reporter = await getDisplayIdentity(db, reporterId);
	const targetType = row.targetType as ReportTargetType;
	const reported = await resolveReportedParty(db, targetType, row.targetId, reporterId);
	const priorReports = await loadPriorReports(
		db,
		row.targetType,
		row.targetId,
		row.id,
		row.createdAt
	);
	const content = await loadContentInContext(db, row);
	const reportedPartyDisplayName = reported.displayName;
	const reviewRemoved = reported.reviewRemoved === true || content.reviewRemoved === true;

	return {
		reportId: row.id as ReportId,
		reporterId,
		reporterDisplayName: reporter.displayName,
		reportedPartyDisplayName,
		targetType,
		targetId: row.targetId,
		targetLabel: targetLabel(targetType, reportedPartyDisplayName, reviewRemoved),
		reviewRemoved,
		reason: row.reason as ReportReason,
		reasonLabel: REPORT_REASON_LABELS[row.reason as ReportReason],
		freeText: row.freeText,
		createdAt: row.createdAt.toISOString(),
		queueAgeLabel: formatQueueAge(row.createdAt, now),
		overdue: isQueueAgeOverdue(row.createdAt, now),
		historySummary: historySummary(priorReports),
		priorReports,
		...content
	};
}

export async function listReportsQueue(db: Database, now: Date): Promise<ReportQueueItem[]> {
	const rows = await db
		.select()
		.from(reports)
		.where(eq(reports.status, 'open'))
		.orderBy(asc(reports.createdAt));

	const items: ReportQueueItem[] = [];
	for (const row of rows) {
		items.push(await mapReportRow(db, row, now));
	}
	return items;
}

export const REPORTS_QUEUE_PAGE_SIZE = 25;

export type ReportsQueueQuery = {
	page: number;
	reason: ReportReason | null;
	sort: 'oldest' | 'newest';
};

export type ReportsQueuePage = {
	items: ReportQueueItem[];
	total: number;
	page: number;
	pageCount: number;
};

/** One page of the open queue, filtered and sorted in SQL so large queues stay fast (A-01). */
export async function listReportsQueuePage(
	db: Database,
	now: Date,
	query: ReportsQueueQuery
): Promise<ReportsQueuePage> {
	const where = query.reason
		? and(eq(reports.status, 'open'), eq(reports.reason, query.reason))
		: eq(reports.status, 'open');
	const [{ total } = { total: 0 }] = await db.select({ total: count() }).from(reports).where(where);
	const pageCount = Math.max(1, Math.ceil(total / REPORTS_QUEUE_PAGE_SIZE));
	const page = Math.min(Math.max(1, Math.trunc(query.page) || 1), pageCount);
	const rows = await db
		.select()
		.from(reports)
		.where(where)
		.orderBy(
			query.sort === 'newest' ? desc(reports.createdAt) : asc(reports.createdAt),
			asc(reports.id)
		)
		.limit(REPORTS_QUEUE_PAGE_SIZE)
		.offset((page - 1) * REPORTS_QUEUE_PAGE_SIZE);

	const items = await Promise.all(rows.map((row) => mapReportRow(db, row, now)));
	return { items, total, page, pageCount };
}

export async function getReportsQueueStats(db: Database, now: Date): Promise<ReportsQueueStats> {
	const rows = await db
		.select({ createdAt: reports.createdAt })
		.from(reports)
		.where(eq(reports.status, 'open'));

	if (rows.length === 0) {
		return { openCount: 0, avgAgeHours: null, maxAgeHours: null, overdueCount: 0 };
	}

	const ages = rows.map((row) => queueAgeHours(row.createdAt, now));
	const total = ages.reduce((sum, age) => sum + age, 0);
	return {
		openCount: rows.length,
		avgAgeHours: total / rows.length,
		maxAgeHours: Math.max(...ages),
		overdueCount: rows.filter((row) => isQueueAgeOverdue(row.createdAt, now)).length
	};
}

export async function getReportContext(
	db: Database,
	reportId: ReportId,
	now: Date
): Promise<ReportQueueItem | null> {
	const rows = await db.select().from(reports).where(eq(reports.id, reportId)).limit(1);
	const row = rows[0];
	if (!row) return null;
	return mapReportRow(db, row, now);
}

export async function findOpenReport(
	db: Database,
	reportId: ReportId
): Promise<typeof reports.$inferSelect | null> {
	const rows = await db
		.select()
		.from(reports)
		.where(and(eq(reports.id, reportId), eq(reports.status, 'open')))
		.limit(1);
	return rows[0] ?? null;
}

export async function countModerationActionsForTarget(
	db: Database,
	targetType: string,
	targetId: string
): Promise<number> {
	const rows = await db
		.select({ id: moderationActions.id })
		.from(moderationActions)
		.where(
			and(eq(moderationActions.targetType, targetType), eq(moderationActions.targetId, targetId))
		);
	return rows.length;
}

export const REPORT_CASE_PAGE_SIZE = 25;

export type OpenReportCaseMember = {
	reportId: ReportId;
	reporterId: UserId;
	reporterDisplayName: string;
	reason: ReportReason;
	reasonLabel: string;
	freeText: string | null;
	createdAt: string;
	queueAgeLabel: string;
};

export type OpenReportCase = {
	targetType: ReportTargetType;
	targetId: string;
	targetLabel: string;
	reportedPartyDisplayName: string;
	reviewRemoved: boolean;
	openCount: number;
	reasonLabels: string[];
	oldestCreatedAt: string;
	queueAgeLabel: string;
	overdue: boolean;
	severity: number;
	historySummary: string;
	priorReports: ReportHistoryItem[];
	members: OpenReportCaseMember[];
	primaryReportId: ReportId;
};

export type OpenReportCaseQuery = {
	page: number;
	reason: ReportReason | null;
	sort: 'oldest' | 'newest' | 'severity';
	search: string;
	pageSize?: number;
};

export type OpenReportCasePage = {
	cases: OpenReportCase[];
	totalCases: number;
	totalReports: number;
	page: number;
	pageCount: number;
};

type OpenReportRow = {
	id: string;
	reporterId: string;
	targetType: string;
	targetId: string;
	reason: string;
	freeText: string | null;
	metadata: unknown;
	createdAt: Date;
};

function groupOpenReports(rows: OpenReportRow[], now: Date) {
	const groups = new Map<string, OpenReportRow[]>();
	for (const row of rows) {
		const key = reportCaseKey(row);
		const list = groups.get(key);
		if (list) list.push(row);
		else groups.set(key, [row]);
	}
	return [...groups.entries()].map(([key, members]) => {
		const oldest = members.reduce(
			(min, row) => (row.createdAt < min ? row.createdAt : min),
			members[0]!.createdAt
		);
		const newest = members.reduce(
			(max, row) => (row.createdAt > max ? row.createdAt : max),
			members[0]!.createdAt
		);
		return {
			key,
			members,
			oldest,
			newest,
			severity: reportCaseSeverity(
				members.map((row) => row.reason as ReportReason),
				oldest,
				now
			)
		};
	});
}

async function historicalReports(
	db: Database,
	targetType: string,
	targetId: string
): Promise<ReportHistoryItem[]> {
	const rows = await db
		.select()
		.from(reports)
		.where(
			and(
				eq(reports.targetType, targetType),
				eq(reports.targetId, targetId),
				ne(reports.status, 'open')
			)
		)
		.orderBy(asc(reports.createdAt));
	return rows.map((row) => ({
		reportId: row.id as ReportId,
		reason: row.reason as ReportReason,
		reasonLabel: REPORT_REASON_LABELS[row.reason as ReportReason],
		status: row.status as ReportHistoryItem['status'],
		createdAt: row.createdAt.toISOString()
	}));
}

async function hydrateOpenReportCase(
	db: Database,
	members: OpenReportRow[],
	now: Date,
	severity: number
): Promise<OpenReportCase> {
	const oldestRow = members.reduce((oldest, row) =>
		row.createdAt < oldest.createdAt ? row : oldest
	);
	const targetType = oldestRow.targetType as ReportTargetType;
	const reported = await resolveReportedParty(
		db,
		targetType,
		oldestRow.targetId,
		oldestRow.reporterId as UserId
	);
	const names = new Map<string, string>();
	const hydrated: OpenReportCaseMember[] = [];
	for (const row of [...members].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
		let reporterDisplayName = names.get(row.reporterId);
		if (!reporterDisplayName) {
			const identity = await getDisplayIdentity(db, row.reporterId as UserId);
			reporterDisplayName = identity.displayName;
			names.set(row.reporterId, reporterDisplayName);
		}
		hydrated.push({
			reportId: row.id as ReportId,
			reporterId: row.reporterId as UserId,
			reporterDisplayName,
			reason: row.reason as ReportReason,
			reasonLabel: REPORT_REASON_LABELS[row.reason as ReportReason],
			freeText: row.freeText,
			createdAt: row.createdAt.toISOString(),
			queueAgeLabel: formatQueueAge(row.createdAt, now)
		});
	}
	const priorReports = await historicalReports(db, oldestRow.targetType, oldestRow.targetId);
	const reasonLabels = [...new Set(hydrated.map((member) => member.reasonLabel))];
	return {
		targetType,
		targetId: oldestRow.targetId,
		targetLabel: targetLabel(targetType, reported.displayName, reported.reviewRemoved === true),
		reportedPartyDisplayName: reported.displayName,
		reviewRemoved: reported.reviewRemoved === true,
		openCount: hydrated.length,
		reasonLabels,
		oldestCreatedAt: oldestRow.createdAt.toISOString(),
		queueAgeLabel: formatQueueAge(oldestRow.createdAt, now),
		overdue: isQueueAgeOverdue(oldestRow.createdAt, now),
		severity,
		historySummary: historySummary(priorReports),
		priorReports,
		members: hydrated,
		primaryReportId: oldestRow.id as ReportId
	};
}

async function caseMatchesSearch(
	db: Database,
	group: ReturnType<typeof groupOpenReports>[number],
	search: string
): Promise<boolean> {
	const needle = search.toLowerCase();
	if (
		group.members.some(
			(row) =>
				row.id.toLowerCase().includes(needle) ||
				row.targetId.toLowerCase().includes(needle) ||
				(row.freeText ?? '').toLowerCase().includes(needle)
		)
	) {
		return true;
	}
	if (/^[0-9a-f-]{8,}$/i.test(search.trim())) return false;
	const sample = group.members[0]!;
	const reported = await resolveReportedParty(
		db,
		sample.targetType as ReportTargetType,
		sample.targetId,
		sample.reporterId as UserId
	);
	if (reported.displayName.toLowerCase().includes(needle)) return true;
	const reporterIds = [...new Set(group.members.map((row) => row.reporterId))];
	for (const reporterId of reporterIds) {
		const identity = await getDisplayIdentity(db, reporterId as UserId);
		if (identity.displayName.toLowerCase().includes(needle)) return true;
	}
	return group.members.some((row) =>
		REPORT_REASON_LABELS[row.reason as ReportReason].toLowerCase().includes(needle)
	);
}

/** Open reports grouped by target so one decision can cover every open report on that target. */
export async function listOpenReportCases(
	db: Database,
	now: Date,
	query: OpenReportCaseQuery
): Promise<OpenReportCasePage> {
	const openRows = await db
		.select({
			id: reports.id,
			reporterId: reports.reporterId,
			targetType: reports.targetType,
			targetId: reports.targetId,
			reason: reports.reason,
			freeText: reports.freeText,
			metadata: reports.metadata,
			createdAt: reports.createdAt
		})
		.from(reports)
		.where(eq(reports.status, 'open'));

	let groups = keepReportCasesForReason(groupOpenReports(openRows, now), query.reason);
	groups.sort((a, b) => {
		if (query.sort === 'severity') {
			return b.severity - a.severity || a.oldest.getTime() - b.oldest.getTime();
		}
		if (query.sort === 'newest') {
			return b.newest.getTime() - a.newest.getTime() || a.key.localeCompare(b.key);
		}
		return a.oldest.getTime() - b.oldest.getTime() || a.key.localeCompare(b.key);
	});

	const search = query.search.trim();
	if (search) {
		const matched = [];
		for (const group of groups) {
			if (await caseMatchesSearch(db, group, search)) matched.push(group);
		}
		groups = matched;
	}

	const totalCases = groups.length;
	const totalReports = groups.reduce((sum, group) => sum + group.members.length, 0);
	const pageSize = Math.min(
		REPORT_CASE_PAGE_SIZE,
		Math.max(1, Math.trunc(query.pageSize ?? REPORT_CASE_PAGE_SIZE) || REPORT_CASE_PAGE_SIZE)
	);
	const pageCount = Math.max(1, Math.ceil(totalCases / pageSize));
	const page = Math.min(Math.max(1, Math.trunc(query.page) || 1), pageCount);
	const slice = groups.slice((page - 1) * pageSize, page * pageSize);
	const cases: OpenReportCase[] = [];
	for (const group of slice) {
		cases.push(await hydrateOpenReportCase(db, group.members, now, group.severity));
	}
	return { cases, totalCases, totalReports, page, pageCount };
}

export async function findOpenReportCaseByMember(
	db: Database,
	reportId: ReportId,
	now: Date
): Promise<OpenReportCase | null> {
	const open = await findOpenReport(db, reportId);
	if (!open) return null;
	const rows = await db
		.select({
			id: reports.id,
			reporterId: reports.reporterId,
			targetType: reports.targetType,
			targetId: reports.targetId,
			reason: reports.reason,
			freeText: reports.freeText,
			metadata: reports.metadata,
			createdAt: reports.createdAt
		})
		.from(reports)
		.where(
			and(
				eq(reports.status, 'open'),
				eq(reports.targetType, open.targetType),
				eq(reports.targetId, open.targetId)
			)
		);
	if (rows.length === 0) return null;
	const group = groupOpenReports(rows, now).find((candidate) =>
		candidate.members.some((row) => row.id === reportId)
	);
	if (!group) return null;
	return hydrateOpenReportCase(db, group.members, now, group.severity);
}
