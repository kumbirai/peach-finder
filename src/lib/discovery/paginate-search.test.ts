import { describe, expect, it } from 'vitest';
import { buildDiscoveryContinuation, mergeUniqueSearchCards } from './paginate-search';
import type { SearchCard } from '$lib/types/discovery';

function card(id: string): SearchCard {
	return {
		providerProfileId: id,
		displayName: `Provider ${id}`,
		photoUrl: null,
		introExtract: 'Intro',
		availability: { state: 'not_available', setAt: null },
		rating: { state: 'new' },
		badges: { identityVerified: false, activeThisWeek: false },
		isFeatured: false,
		priceFromCents: 10_000,
		areaName: 'Rosebank',
		distanceKm: null,
		outsideLocalRadius: false,
		languages: ['English'],
		messageHref: `/provider/${id}/message`
	};
}

describe('mergeUniqueSearchCards', () => {
	it('appends only cards not already shown', () => {
		const first = [card('a'), card('b')];
		const incoming = [card('b'), card('c')];
		const { merged, added } = mergeUniqueSearchCards(first, incoming);
		expect(merged.map((c) => c.providerProfileId)).toEqual(['a', 'b', 'c']);
		expect(added.map((c) => c.providerProfileId)).toEqual(['c']);
	});
});

describe('buildDiscoveryContinuation', () => {
	it('records the next cursor and first new row for focus restore', () => {
		const snapshot = buildDiscoveryContinuation({
			fingerprint: 'available=1',
			previousExtra: [card('a')],
			added: [card('b')],
			nextCursor: 'cursor-2'
		});
		expect(snapshot.extraCards).toHaveLength(2);
		expect(snapshot.nextCursor).toBe('cursor-2');
		expect(snapshot.focusId).toBe('b');
	});
});
