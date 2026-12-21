import type { SearchUrlState } from '$lib/search-url';
import { describe, expect, it } from 'vitest';
import {
	areaLandingHasIndexedFilters,
	areaLandingSearchHref,
	resolveAreaLandingCanonical
} from './area-search-url';

function areaSearchState(overrides: Partial<SearchUrlState> = {}): SearchUrlState {
	return {
		q: '',
		verified: false,
		available: false,
		langs: [],
		tags: [],
		minRating: null,
		minReviews: null,
		priceMin: null,
		priceMax: null,
		near: true,
		lat: null,
		lng: null,
		areaSlug: 'rosebank',
		enteredQuery: null,
		...overrides
	};
}

describe('area search URLs', () => {
	it('areaLandingSearchHref omits area and near from query string', () => {
		const href = areaLandingSearchHref(
			'rosebank',
			areaSearchState({ verified: true, areaSlug: 'rosebank' })
		);
		expect(href).toBe('/massage-therapists/rosebank?verified=1');
	});

	it('resolveAreaLandingCanonical noindexes filtered views', () => {
		const url = new URL('https://peach.example/massage-therapists/sandton?verified=1');
		const { canonical, noindex } = resolveAreaLandingCanonical(
			'https://peach.example',
			'sandton',
			url,
			areaSearchState({ verified: true, areaSlug: 'sandton' })
		);
		expect(canonical).toBe('https://peach.example/massage-therapists/sandton');
		expect(noindex).toBe(true);
	});

	it('resolveAreaLandingCanonical keeps cursor on canonical when unfiltered', () => {
		const url = new URL('https://peach.example/massage-therapists/rosebank?cursor=abc');
		const { noindex } = resolveAreaLandingCanonical(
			'https://peach.example',
			'rosebank',
			url,
			areaSearchState({ areaSlug: 'rosebank' })
		);
		expect(noindex).toBe(false);
	});

	it('areaLandingHasIndexedFilters detects query and filter params', () => {
		expect(areaLandingHasIndexedFilters(areaSearchState({ q: 'swedish' }))).toBe(true);
	});
});
