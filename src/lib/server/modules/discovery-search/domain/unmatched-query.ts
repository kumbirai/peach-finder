export function normalizedUnmatchedQuery(raw: string): string | null {
	const query = raw.trim().replace(/\s+/gu, ' ').toLocaleLowerCase('en-ZA');
	if (query.length < 2 || query.length > 120 || /@|\d[\d\s()+-]{6,}\d/u.test(query)) return null;
	return query;
}
