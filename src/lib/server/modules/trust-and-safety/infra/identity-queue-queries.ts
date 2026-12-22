import { and, asc, eq, sql } from 'drizzle-orm';
import type { Database } from '../../../db';
import { anonymousAuth } from '../../../shared/auth-context';
import type { ProviderProfileId, VerificationCaseId } from '../../../shared/ids';
import { getProfileOwnerDisplayName, getPublicProfile } from '../../provider-profile';
import type { PublicProfile } from '../../provider-profile';
import { formatQueueAge, isQueueAgeOverdue, queueAgeHours } from '../domain/queue-age';
import { verificationCases } from './schema';

/** Pending cases an admin can actually review — a case without documents never reaches the queue. */
const reviewablePending = and(
	eq(verificationCases.status, 'pending'),
	sql`cardinality(${verificationCases.docPhotoIds}) > 0`
);

export type IdentityQueueItem = {
	caseId: VerificationCaseId;
	providerProfileId: ProviderProfileId;
	displayName: string;
	submittedAt: string;
	queueAgeLabel: string;
	overdue: boolean;
	docPhotoIds: string[];
	docKinds: string[];
	profile: PublicProfile;
};

export type IdentityQueueStats = {
	pendingCount: number;
	avgAgeHours: number | null;
	maxAgeHours: number | null;
	overdueCount: number;
};

export type IdentityAttentionItem = {
	caseId: string;
	displayName: string;
	queueAgeLabel: string;
	overdue: boolean;
};

export async function listIdentityQueue(db: Database, now: Date): Promise<IdentityQueueItem[]> {
	const rows = await db
		.select()
		.from(verificationCases)
		.where(reviewablePending)
		.orderBy(asc(verificationCases.submittedAt));

	const items: IdentityQueueItem[] = [];
	for (const row of rows) {
		const profileResult = await getPublicProfile(
			db,
			row.providerProfileId as ProviderProfileId,
			anonymousAuth('127.0.0.1'),
			{ requirePublished: false }
		);
		if (!profileResult.ok) continue;

		const submittedAt = row.submittedAt;
		items.push({
			caseId: row.id as VerificationCaseId,
			providerProfileId: row.providerProfileId as ProviderProfileId,
			displayName: profileResult.value.displayName,
			submittedAt: submittedAt.toISOString(),
			queueAgeLabel: formatQueueAge(submittedAt, now),
			overdue: isQueueAgeOverdue(submittedAt, now),
			docPhotoIds: row.docPhotoIds ?? [],
			docKinds: (row.docPhotoIds ?? []).map((_, index) => (index === 0 ? 'id' : 'selfie')),
			profile: profileResult.value
		});
	}
	return items;
}

export async function getIdentityQueueStats(db: Database, now: Date): Promise<IdentityQueueStats> {
	const rows = await db
		.select({ submittedAt: verificationCases.submittedAt })
		.from(verificationCases)
		.where(reviewablePending);

	if (rows.length === 0) {
		return { pendingCount: 0, avgAgeHours: null, maxAgeHours: null, overdueCount: 0 };
	}

	const ages = rows.map((row) => queueAgeHours(row.submittedAt, now));
	const total = ages.reduce((sum, age) => sum + age, 0);
	return {
		pendingCount: rows.length,
		avgAgeHours: total / rows.length,
		maxAgeHours: Math.max(...ages),
		overdueCount: rows.filter((row) => isQueueAgeOverdue(row.submittedAt, now)).length
	};
}

/** Oldest pending identity cases, without embedding each public profile. */
export async function listIdentityAttention(
	db: Database,
	now: Date,
	limit = 5
): Promise<IdentityAttentionItem[]> {
	const rows = await db
		.select({
			id: verificationCases.id,
			providerProfileId: verificationCases.providerProfileId,
			submittedAt: verificationCases.submittedAt
		})
		.from(verificationCases)
		.where(reviewablePending)
		.orderBy(asc(verificationCases.submittedAt))
		.limit(limit);

	const items: IdentityAttentionItem[] = [];
	for (const row of rows) {
		items.push({
			caseId: row.id,
			displayName: await getProfileOwnerDisplayName(db, row.providerProfileId as ProviderProfileId),
			queueAgeLabel: formatQueueAge(row.submittedAt, now),
			overdue: isQueueAgeOverdue(row.submittedAt, now)
		});
	}
	return items;
}

export async function findPendingVerificationCase(
	db: Database,
	caseId: VerificationCaseId
): Promise<typeof verificationCases.$inferSelect | null> {
	const rows = await db
		.select()
		.from(verificationCases)
		.where(and(eq(verificationCases.id, caseId), eq(verificationCases.status, 'pending')))
		.limit(1);
	return rows[0] ?? null;
}
