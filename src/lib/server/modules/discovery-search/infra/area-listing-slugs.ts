import { eq, max } from 'drizzle-orm';
import type { Database } from '../../../db';
import { areas } from '../../platform-configuration/infra/schema';
import { searchProjection } from './schema';

export type AreaWithPublicListings = {
	slug: string;
	updatedAt: Date;
};

export async function listAreaSlugsWithPublicListings(
	db: Database
): Promise<AreaWithPublicListings[]> {
	const rows = await db
		.select({
			slug: areas.slug,
			updatedAt: max(searchProjection.updatedAt).as('updated_at')
		})
		.from(searchProjection)
		.innerJoin(areas, eq(areas.id, searchProjection.areaId))
		.where(eq(areas.isActive, true))
		.groupBy(areas.slug);

	return rows
		.filter((row): row is { slug: string; updatedAt: Date } => row.updatedAt != null)
		.map((row) => ({
			slug: row.slug,
			updatedAt: row.updatedAt
		}));
}