export type LexiconMaps = Record<string, unknown>;

const FILTER_LABELS: Record<string, string> = {
	available_now: 'Available now',
	highly_rated: 'Highly rated',
	verified: 'Identity verified',
	near_me: 'Near me'
};

/** Readable lexicon target. A synonym of itself is a blocked term, not a mapping. */
export function lexiconTargetLabel(
	entryType: string,
	term: string,
	mapsTo: unknown,
	tagNames: ReadonlyMap<string, string> = new Map()
): string {
	if (!mapsTo || typeof mapsTo !== 'object') return 'Unmapped';
	const maps = mapsTo as LexiconMaps;
	if (entryType === 'service_term') {
		const id = String(maps.serviceTagId ?? '');
		return `→ ${tagNames.get(id) ?? 'Service tag'}`;
	}
	if (entryType === 'language') {
		return `→ language: ${String(maps.language ?? '')}`;
	}
	if (entryType === 'synonym') {
		const of = String(maps.of ?? '');
		if (of.trim().toLowerCase() === term.trim().toLowerCase()) return 'Blocked term';
		return `→ ${of}`;
	}
	if (typeof maps.filter === 'string') {
		return `→ filter: ${FILTER_LABELS[maps.filter] ?? maps.filter}`;
	}
	return 'Unmapped';
}
