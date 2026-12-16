/** Human-readable distance to a provider's stated area (FR-SRCH-06). */
export function formatDistanceKm(distanceKm: number): string {
	if (!Number.isFinite(distanceKm) || distanceKm < 0) return '';
	if (distanceKm < 1) return `${Math.round(distanceKm * 1000)} m`;
	return `${distanceKm < 10 ? distanceKm.toFixed(1) : Math.round(distanceKm).toString()} km`;
}

/** Discovery card distance line — avoids implying metre-precise premises (PF-09). */
export function formatDiscoveryDistanceLabel(
	areaName: string,
	distanceKm: number | null | undefined
): string {
	if (distanceKm == null || !Number.isFinite(distanceKm)) return areaName;
	if (distanceKm < 0.05) return `${areaName} · In your selected area`;
	const formatted = formatDistanceKm(distanceKm);
	if (!formatted) return areaName;
	return `${areaName} · approx. ${formatted} away`;
}
