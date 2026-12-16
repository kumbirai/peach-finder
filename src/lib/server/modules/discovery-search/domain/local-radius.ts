/**
 * Seekers using Near me are looking for someone they can actually reach.
 * 25 km covers a city core (Rosebank to Sandton is about 4 km) and leaves
 * other metros in a separate farther-away group.
 */
export const LOCAL_PROXIMITY_RADIUS_KM = 25;

export function isOutsideLocalRadius(distanceKm: number | null): boolean {
	return distanceKm != null && distanceKm > LOCAL_PROXIMITY_RADIUS_KM;
}
