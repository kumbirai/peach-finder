import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('seedReviews', () => {
	it('clears review-fixture blocks after reseeding threads', () => {
		const path = fileURLToPath(new URL('./seed-reviews.ts', import.meta.url));
		const source = readFileSync(path, 'utf8');
		expect(source).toContain('clearBlocksForReviewFixtures');
	});

	it('deletes thread messages before deleting review fixture threads', () => {
		const path = fileURLToPath(new URL('./seed-reviews.ts', import.meta.url));
		const source = readFileSync(path, 'utf8');
		expect(source).toContain('delete(messages)');
		expect(source.indexOf('delete(messages)')).toBeLessThan(source.indexOf('delete(threads)'));
	});
});
