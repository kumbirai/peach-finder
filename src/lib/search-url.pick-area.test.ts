import { describe, expect, it } from 'vitest';
import { PICK_AREA_PARAM, searchAnotherAreaHref, type SearchUrlState } from './search-url';

const baseState = (): SearchUrlState => ({
	q: 'deep tissue',
	verified: false,
	available: true,
	langs: [],
	tags: [],
	minRating: null,
	minReviews: null,
	priceMin: null,
	priceMax: null,
	near: true,
	lat: null,
	lng: null,
	areaSlug: 'pretoria',
	enteredQuery: 'Deep tissue, available now'
});

describe('searchAnotherAreaHref (PF-01)', () => {
	it('clears proximity but keeps filters and query text', () => {
		const href = searchAnotherAreaHref(baseState());
		expect(href).toContain('available=1');
		expect(href).toContain('entered=');
		expect(href).toContain(`${PICK_AREA_PARAM}=1`);
		expect(href).not.toContain('area=pretoria');
		expect(href).toContain('#discovery-search');
	});
});
