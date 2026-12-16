import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { initialProfileReviews, nextLoadedReviews, syncLoadedReviews } from './profile-review-list';

describe('initialProfileReviews', () => {
	it('copies the loaded reviews and cursor for the first paint', () => {
		const reviews = [{ id: 'r1', body: 'Updated after my second visit' }];
		expect(initialProfileReviews(reviews, 'cursor-1')).toEqual({
			items: reviews,
			cursor: 'cursor-1'
		});
		expect(initialProfileReviews(reviews, 'cursor-1').items).not.toBe(reviews);
	});

	it('starts from an empty list only when the profile has no reviews', () => {
		expect(initialProfileReviews([], null)).toEqual({ items: [], cursor: null });
		expect(initialProfileReviews([], undefined).cursor).toBeNull();
	});

	it('keeps reviews already loaded when the server page is unchanged', () => {
		const loaded = [{ id: 'a' }, { id: 'b' }, { id: 'older' }];
		expect(syncLoadedReviews(loaded, [{ id: 'a' }, { id: 'b' }], 'cursor-2')).toBeNull();
	});

	it('replaces the list when the profile or the first page changes', () => {
		expect(
			syncLoadedReviews([{ id: 'amara-1' }, { id: 'amara-extra' }], [{ id: 'lerato-1' }], null)
		).toEqual({
			items: [{ id: 'lerato-1' }],
			cursor: null
		});
		expect(syncLoadedReviews([], [{ id: 'a' }], 'cursor-1')).toEqual({
			items: [{ id: 'a' }],
			cursor: 'cursor-1'
		});
		expect(syncLoadedReviews([{ id: 'a' }], [], null)).toEqual({ items: [], cursor: null });
		expect(syncLoadedReviews([], [], null)).toBeNull();
	});

	it('starts over when the visitor opens a different profile', () => {
		expect(
			nextLoadedReviews({
				profileId: 'amara',
				items: [{ id: 'amara-1' }, { id: 'amara-extra' }],
				nextProfileId: 'lerato',
				server: [],
				serverCursor: null
			})
		).toEqual({ profileId: 'lerato', items: [], cursor: null });
		expect(
			nextLoadedReviews({
				profileId: 'amara',
				items: [{ id: 'a' }, { id: 'older' }],
				nextProfileId: 'amara',
				server: [{ id: 'a' }],
				serverCursor: 'cursor-2'
			})
		).toBeNull();
	});

	it('remounts the public profile when the provider id changes', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/provider/[id]/+page.svelte'),
			'utf8'
		);
		expect(source).toMatch(/\{#key data\.profile\.id\}/);
	});
});
