import type { SearchCard } from '$lib/types/discovery';
import type { DiscoveryContinuation } from './continuation-history';

export async function fetchDiscoverySearchPage(
	queryString: string,
	signal?: AbortSignal
): Promise<{ data: SearchCard[]; meta: { nextCursor: string | null } }> {
	const init: RequestInit = signal ? { signal } : {};
	const response = await fetch(`/api/discovery/search?${queryString}`, init);
	if (!response.ok) throw new Error('Search request failed');
	return response.json();
}

export function mergeUniqueSearchCards(
	existing: SearchCard[],
	incoming: SearchCard[]
): { merged: SearchCard[]; added: SearchCard[] } {
	const seen = new Set(existing.map((card) => card.providerProfileId));
	const added = incoming.filter((card) => !seen.has(card.providerProfileId));
	return { merged: [...existing, ...added], added };
}

export function buildDiscoveryContinuation(input: {
	fingerprint: string;
	previousExtra: SearchCard[];
	added: SearchCard[];
	nextCursor: string | null;
}): DiscoveryContinuation {
	const extraCards = [...input.previousExtra, ...input.added];
	return {
		fingerprint: input.fingerprint,
		extraCards,
		nextCursor: input.nextCursor,
		focusId: input.added[0]?.providerProfileId ?? null
	};
}
