import type { SearchCard } from '$lib/types/discovery';

/** Extra result pages kept on the history entry for the active search. */
export type DiscoveryContinuation = {
	fingerprint: string;
	extraCards: SearchCard[];
	nextCursor: string | null;
	focusId: string | null;
};

/** Restore appended rows only when they belong to the search now on screen. */
export function continuationForFingerprint(
	saved: DiscoveryContinuation | undefined,
	fingerprint: string
): DiscoveryContinuation | null {
	if (!saved || saved.fingerprint !== fingerprint) return null;
	return saved;
}
