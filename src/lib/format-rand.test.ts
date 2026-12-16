import { describe, expect, it } from 'vitest';
import { formatRand } from './format-rand';

describe('formatRand', () => {
	it.each([
		[0, 'R0'],
		[9_900, 'R99'],
		[9_950, 'R99.50'],
		[65_000, 'R650'],
		[120_000, 'R1 200'],
		[123_456_78, 'R123 456.78'],
		[-9_900, '-R99']
	])('%i cents → %s', (cents, expected) => {
		expect(formatRand(cents)).toBe(expected);
	});
});
