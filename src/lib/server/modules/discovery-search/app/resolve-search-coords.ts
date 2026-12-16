import { haversineKm } from '../../../../geo/haversine';
import type { Database } from '../../../db';
import { findNearestActiveArea, getActiveAreaBySlug } from '../../platform-configuration';
import { LOCAL_PROXIMITY_RADIUS_KM } from '../domain/local-radius';

export type ResolvedSearchCoords = {
	lat: number | null;
	lng: number | null;
	areaName: string | null;
};

export async function resolveDeviceSearchArea(db: Database, lat: number, lng: number) {
	const area = await findNearestActiveArea(db, lat, lng);
	if (!area) return null;
	const distanceKm = haversineKm(lat, lng, area.centroidLat, area.centroidLng);
	return distanceKm <= LOCAL_PROXIMITY_RADIUS_KM ? area : null;
}

/** Transient viewer position for proximity — never written to storage (FR-PRIV-02). */
export async function resolveSearchCoords(
	db: Database,
	input: { lat?: number; lng?: number; areaSlug?: string }
): Promise<ResolvedSearchCoords> {
	if (
		input.lat != null &&
		input.lng != null &&
		Number.isFinite(input.lat) &&
		Number.isFinite(input.lng) &&
		Math.abs(input.lat) <= 90 &&
		Math.abs(input.lng) <= 180
	) {
		return { lat: input.lat, lng: input.lng, areaName: null };
	}

	const slug = input.areaSlug?.trim();
	if (slug) {
		const area = await getActiveAreaBySlug(db, slug);
		if (area) {
			return {
				lat: area.centroidLat,
				lng: area.centroidLng,
				areaName: area.name
			};
		}
	}

	return { lat: null, lng: null, areaName: null };
}
