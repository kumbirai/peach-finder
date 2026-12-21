import { desc, gte, lt, sql } from 'drizzle-orm';
import type { Database } from '../../../db';
import { unmatchedQueryDaily } from './schema';

export function normalizedUnmatchedQuery(raw: string): string | null {
	const query = raw.trim().replace(/\s+/gu, ' ').toLocaleLowerCase('en-ZA');
	if (query.length < 2 || query.length > 120 || /@|\d[\d\s()+-]{6,}\d/u.test(query)) return null;
	return query;
}

export async function recordUnmatchedQuery(
	db: Database,
	raw: string,
	now = new Date()
): Promise<void> {
	const query = normalizedUnmatchedQuery(raw);
	if (!query) return;
	const day = now.toISOString().slice(0, 10);
	await db
		.insert(unmatchedQueryDaily)
		.values({ day, query, searches: 1, lastSeenAt: now })
		.onConflictDoUpdate({
			target: [unmatchedQueryDaily.day, unmatchedQueryDaily.query],
			set: {
				searches: sql`${unmatchedQueryDaily.searches} + 1`,
				lastSeenAt: now
			}
		});
}

export async function listUnmatchedQueries(db: Database, now = new Date()) {
	const start = new Date(now);
	start.setUTCDate(start.getUTCDate() - 29);
	const rows = await db
		.select({
			query: unmatchedQueryDaily.query,
			searches: sql<number>`sum(${unmatchedQueryDaily.searches})::integer`,
			lastSeenAt: sql<string>`max(${unmatchedQueryDaily.lastSeenAt})`
		})
		.from(unmatchedQueryDaily)
		.where(gte(unmatchedQueryDaily.day, start.toISOString().slice(0, 10)))
		.groupBy(unmatchedQueryDaily.query)
		.orderBy(
			desc(sql`sum(${unmatchedQueryDaily.searches})`),
			desc(sql`max(${unmatchedQueryDaily.lastSeenAt})`)
		)
		.limit(50);
	return rows.map((row) => ({ ...row, lastSeenAt: new Date(row.lastSeenAt).toISOString() }));
}

export async function pruneUnmatchedQueries(db: Database, now = new Date()): Promise<number> {
	const cutoff = new Date(now);
	cutoff.setUTCDate(cutoff.getUTCDate() - 90);
	const removed = await db
		.delete(unmatchedQueryDaily)
		.where(lt(unmatchedQueryDaily.day, cutoff.toISOString().slice(0, 10)))
		.returning({ query: unmatchedQueryDaily.query });
	return removed.length;
}
