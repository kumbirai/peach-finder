import { desc } from 'drizzle-orm';
import type { Database } from '../../../db';
import type { ProviderProfileId } from '../../../shared/ids';
import { searchProjection } from './schema';

export type PublicSitemapProfileEntry = {
	providerProfileId: ProviderProfileId;
	updatedAt: Date;
};

export async function listPublicSitemapProfileEntries(
	db: Database
): Promise<PublicSitemapProfileEntry[]> {
	const rows = await db
		.select({
			providerProfileId: searchProjection.providerProfileId,
			updatedAt: searchProjection.updatedAt
		})
		.from(searchProjection)
		.orderBy(desc(searchProjection.updatedAt));

	return rows.map((row) => ({
		providerProfileId: row.providerProfileId as ProviderProfileId,
		updatedAt: row.updatedAt
	}));
}
