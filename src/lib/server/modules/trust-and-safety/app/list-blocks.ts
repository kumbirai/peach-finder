import type { Database } from '../../../db';
import type { UserId } from '../../../shared/ids';
import { Ok, type Result, type UseCaseError } from '../../../shared/result';
export type BlockListItem = {
	blockedId: UserId;
	displayName: string;
	blockedAt: string;
};

export function createListBlocks(dependencies: {
	listBlocksForUser: (db: Database, blockerId: UserId) => Promise<BlockListItem[]>;
}) {
	return async function listBlocks(
		db: Database,
		blockerId: UserId
	): Promise<Result<BlockListItem[], UseCaseError>> {
		const items = await dependencies.listBlocksForUser(db, blockerId);
		return Ok(items);
	};
}
