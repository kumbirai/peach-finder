const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
	return (degrees * Math.PI) / 180;
}

/** Great-circle distance in kilometres. Identical points return 0. */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
	const dLat = toRadians(lat2 - lat1);
	const dLng = toRadians(lng2 - lng1);
	const a =
		Math.sin(dLat / 2) ** 2 +
		Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
	return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export type AreaPoint = {
	centroidLat: number;
	centroidLng: number;
};

export function pickNearestArea<T extends AreaPoint>(
	candidates: readonly T[],
	lat: number,
	lng: number
): T | null {
	let nearest: T | null = null;
	let nearestKm = Number.POSITIVE_INFINITY;
	for (const candidate of candidates) {
		const distanceKm = haversineKm(lat, lng, candidate.centroidLat, candidate.centroidLng);
		if (distanceKm < nearestKm) {
			nearest = candidate;
			nearestKm = distanceKm;
		}
	}
	return nearest;
}
