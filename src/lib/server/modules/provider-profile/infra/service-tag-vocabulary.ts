import { eq, sql } from 'drizzle-orm';
import type { Database, Transaction } from '../../../db';
import type { TagVocabulary } from '../../../../service-tag-match';
import { serviceTags } from './schema';

/** Active tags plus the search lexicon's service phrases, for linking services to tags (B-03). */
export async function loadTagVocabulary(db: Database | Transaction): Promise<TagVocabulary> {
	const [tags, synonyms] = await Promise.all([
		db
			.select({ id: serviceTags.id, name: serviceTags.name })
			.from(serviceTags)
			.where(eq(serviceTags.isActive, true)),
		db.execute<{ term: string; service_tag_id: string }>(sql`
			SELECT term, maps_to->>'serviceTagId' AS service_tag_id
			FROM platform_configuration.lexicon_entry
			WHERE is_active = true
				AND entry_type = 'service_term'
				AND maps_to ? 'serviceTagId'
		`)
	]);
	return {
		tags,
		synonyms: synonyms.map((row) => ({ term: row.term, serviceTagId: row.service_tag_id }))
	};
}
