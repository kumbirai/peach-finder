import { describe, expect, it } from 'vitest';
import { parseSortKey, SEARCH_SORT_KEY_LENGTH } from './search-cursor';

const key = [0, -1, -1_700_000_000, 0, 0, -1, 4.4, 0, 1e20, -4.8, -12];

describe('search cursor sort key', () => {
	it('accepts the eleven-part ranking key used by search', () => {
		expect(SEARCH_SORT_KEY_LENGTH).toBe(11);
		expect(parseSortKey(key)).toEqual(key);
	});

	it('accepts the text form Postgres returns for a float array', () => {
		expect(parseSortKey(`{${key.join(',')}}`)).toEqual(key);
	});

	it('rejects keys from earlier, shorter rankings', () => {
		expect(parseSortKey(key.slice(0, 10))).toBeNull();
		expect(parseSortKey(key.slice(0, 9))).toBeNull();
		expect(parseSortKey('{0,-1}')).toBeNull();
		expect(parseSortKey('not-a-key')).toBeNull();
		expect(parseSortKey(null)).toBeNull();
	});
});
