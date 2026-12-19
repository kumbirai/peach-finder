import type { SearchCard } from '$lib/types/discovery';

export type ResultsSummaryInput = {
	totalCount: number;
	shownCount: number;
	proximityLabel: string | null;
	areaName?: string;
	/** Matches within the local radius across the full result set (not only the current page). */
	localMatchCount?: number | null;
	localRadiusKm?: number;
	/** True when the first page includes matches outside the local radius (PF-02). */
	showingFartherFallback?: boolean;
};

function noun(count: number): string {
	return count === 1 ? 'therapist' : 'therapists';
}

/** Headline count for discovery results (PF-02). */
export function buildResultsSummary(input: ResultsSummaryInput): string {
	const {
		totalCount,
		shownCount,
		proximityLabel,
		areaName,
		localMatchCount = null,
		localRadiusKm = 25,
		showingFartherFallback = false
	} = input;

	const place =
		proximityLabel?.replace(/^Near\s+/i, '') ??
		(areaName ? areaName : null);

	if (proximityLabel && place) {
		const local =
			localMatchCount != null
				? localMatchCount
				: totalCount;
		if (local === 0 && showingFartherFallback) {
			return `No matching therapists within ${localRadiusKm} km near ${place}. Showing therapists farther away.`;
		}
		if (local === 0) {
			return `No matching therapists within the local area near ${place}`;
		}
		return `${local} ${noun(local)} near ${place}`;
	}

	if (shownCount < totalCount) {
		return `Showing ${shownCount} of ${totalCount} ${noun(totalCount)}`;
	}
	return `${totalCount} ${noun(totalCount)}`;
}

/** Count local-radius cards on the current page (fallback when server count is absent). */
export function countLocalOnPage(cards: SearchCard[]): number {
	return cards.filter((card) => !card.outsideLocalRadius).length;
}