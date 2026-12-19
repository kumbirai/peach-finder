import { describe, expect, it } from 'vitest';
import { buildResultsSummary, countLocalOnPage } from './results-summary';
import type { SearchCard } from '$lib/types/discovery';

const baseCard = (overrides: Partial<SearchCard> = {}): SearchCard =>
	({
		providerProfileId: '01900000-0000-7000-8000-000000000101',
		displayName: 'Test',
		photoUrl: null,
		introExtract: '',
		availability: { state: 'not_available', setAt: null },
		rating: { state: 'new' },
		badges: { identityVerified: false, activeThisWeek: false },
		isFeatured: false,
		priceFromCents: null,
		areaName: 'Rosebank',
		distanceKm: 2,
		outsideLocalRadius: false,
		languages: [],
		messageHref: '/messages/compose/x',
		...overrides
	}) satisfies SearchCard;

describe('buildResultsSummary', () => {
	it('uses local match count near a named place without overstating totals', () => {
		expect(
			buildResultsSummary({
				totalCount: 13,
				shownCount: 13,
				proximityLabel: 'Near Rosebank',
				localMatchCount: 7
			})
		).toBe('7 therapists near Rosebank');
	});

	it('handles zero local matches', () => {
		expect(
			buildResultsSummary({
				totalCount: 6,
				shownCount: 6,
				proximityLabel: 'Near Rosebank',
				localMatchCount: 0
			})
		).toBe('No matching therapists within the local area near Rosebank');
	});

	it('combines zero-local and farther-away fallback in one status (PF-02)', () => {
		expect(
			buildResultsSummary({
				totalCount: 4,
				shownCount: 4,
				proximityLabel: 'Near Pretoria',
				localMatchCount: 0,
				localRadiusKm: 25,
				showingFartherFallback: true
			})
		).toBe(
			'No matching therapists within 25 km near Pretoria. Showing therapists farther away.'
		);
	});

	it('falls back to paginated wording without proximity', () => {
		expect(
			buildResultsSummary({
				totalCount: 40,
				shownCount: 20,
				proximityLabel: null
			})
		).toBe('Showing 20 of 40 therapists');
	});
});

describe('countLocalOnPage', () => {
	it('counts only in-radius cards', () => {
		const cards = [
			baseCard({ outsideLocalRadius: false }),
			baseCard({ providerProfileId: '2', outsideLocalRadius: true })
		];
		expect(countLocalOnPage(cards)).toBe(1);
	});
});