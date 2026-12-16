import type { Database } from '../../../db';
import type { UserId } from '../../../shared/ids';
import type { ProviderProfileId } from '../../../shared/ids';
import type { DashboardRangeDays } from '../domain/metric-definitions';

export function createGetDashboardForOwner<DashboardView>(dependencies: {
	getOwnedProfileId: (db: Database, ownerId: UserId) => Promise<ProviderProfileId | null>;
	listServiceTagIds: (db: Database, profileId: ProviderProfileId) => Promise<string[]>;
	computeDashboard: (
		db: Database,
		profileId: ProviderProfileId,
		rangeDays: DashboardRangeDays,
		now: Date,
		tagIds: Set<string>
	) => Promise<DashboardView>;
}) {
	return async function getDashboardForOwner(
		db: Database,
		ownerId: UserId,
		rangeDays: DashboardRangeDays,
		now = new Date()
	) {
		const profileId = await dependencies.getOwnedProfileId(db, ownerId);
		if (!profileId) return null;

		const tagIds = await dependencies.listServiceTagIds(db, profileId);
		return dependencies.computeDashboard(db, profileId, rangeDays, now, new Set(tagIds));
	};
}
