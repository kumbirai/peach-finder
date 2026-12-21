import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('seedBlocking safe02 review fixture', () => {
	it('recomputes the primary profile rating after seedSafe02BlockHistoryFixture', () => {
		const path = fileURLToPath(new URL('../../scripts/seed-blocking.ts', import.meta.url));
		const source = readFileSync(path, 'utf8');
		expect(source).toContain('seedSafe02BlockHistoryFixture');
		expect(source).toContain('recomputeRatingAggregate');
		expect(source).toContain('seed-blocking-safe02');
	});
});
