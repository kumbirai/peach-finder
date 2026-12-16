/**
 * Ranking key written into a search cursor. The SQL sort_key array and this
 * length must stay the same, or the next page is decoded as empty and search
 * repeats the first page.
 *
 * 1 local bucket, 2 availability, 3 availability recency, 4 featuring,
 * 5 text relevance, 6 has a photo, 7 distance, 8 active this week,
 * 9 last activity, 10 rating, 11 review count.
 */
export const SEARCH_SORT_KEY_LENGTH = 11;

export function parseSortKey(value: unknown): number[] | null {
	const parts = Array.isArray(value)
		? value
		: typeof value === 'string'
			? value
					.trim()
					.replace(/^\{|\}$/g, '')
					.split(',')
			: null;
	if (!parts || parts.length !== SEARCH_SORT_KEY_LENGTH) return null;
	const numbers = parts.map((part) =>
		typeof part === 'number' ? part : Number(String(part).trim())
	);
	if (numbers.some((part) => !Number.isFinite(part))) return null;
	return numbers;
}
