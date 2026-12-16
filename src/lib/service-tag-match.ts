/**
 * Links a provider's service to the search tag it describes, so listing "Deep tissue massage"
 * makes the provider findable under the "Deep tissue" tag (B-03).
 */

export type TagVocabularyEntry = { id: string; name: string };

/** A lexicon phrase seekers type that resolves to a tag ("sports recovery" → Sports). */
export type TagSynonym = { term: string; serviceTagId: string };

export type TagVocabulary = {
	tags: TagVocabularyEntry[];
	synonyms: TagSynonym[];
};

/** Words that describe the vertical rather than the service, so they never decide a match. */
const GENERIC_WORDS = new Set(['massage', 'massages', 'therapy', 'treatment', 'session']);

export function normalizeServicePhrase(raw: string): string {
	return raw
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s]/gu, ' ')
		.split(/\s+/)
		.filter((word) => word && !GENERIC_WORDS.has(word))
		.join(' ');
}

/** The active tag a service name stands for, or null when the name maps to no tag. */
export function matchServiceTag(serviceName: string, vocabulary: TagVocabulary): string | null {
	const phrase = normalizeServicePhrase(serviceName);
	if (!phrase) return null;
	const activeIds = new Set(vocabulary.tags.map((tag) => tag.id));
	const byName = vocabulary.tags.find((tag) => normalizeServicePhrase(tag.name) === phrase);
	if (byName) return byName.id;
	const bySynonym = vocabulary.synonyms.find(
		(synonym) =>
			activeIds.has(synonym.serviceTagId) && normalizeServicePhrase(synonym.term) === phrase
	);
	return bySynonym?.serviceTagId ?? null;
}
