import { and, desc, eq } from 'drizzle-orm';
import type { Database } from '../../../db';
import type { UserId } from '../../../shared/ids';
import { getDisplayIdentity } from '../../identity-and-access';
import type { BlockListItem } from '../app/list-blocks';
import { blocks } from '../infra/schema';

export async function getBlockPairCreatedAt(
	db: Database,
	blockerId: UserId,
	blockedId: UserId
): Promise<Date | null> {
	const rows = await db
		.select({ createdAt: blocks.createdAt })
		.from(blocks)
		.where(and(eq(blocks.blockerId, blockerId), eq(blocks.blockedId, blockedId)))
		.limit(1);
	return rows[0]?.createdAt ?? null;
}

export async function listBlocksForUser(db: Database, blockerId: UserId): Promise<BlockListItem[]> {
	const rows = await db
		.select({
			blockedId: blocks.blockedId,
			createdAt: blocks.createdAt
		})
		.from(blocks)
		.where(eq(blocks.blockerId, blockerId))
		.orderBy(desc(blocks.createdAt));

	const items: BlockListItem[] = [];
	for (const row of rows) {
		const identity = await getDisplayIdentity(db, row.blockedId as UserId);
		items.push({
			blockedId: row.blockedId as UserId,
			displayName: identity.isDeleted ? 'Deleted account' : identity.displayName,
			blockedAt: row.createdAt.toISOString()
		});
	}
	return items;
}
