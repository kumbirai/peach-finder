import { describe, expect, it } from 'vitest';
import { matchServiceTag, normalizeServicePhrase, type TagVocabulary } from './service-tag-match';

const DEEP_TISSUE = '01900000-0000-7000-8000-000000000201';
const SWEDISH = '01900000-0000-7000-8000-000000000202';
const SPORTS = '01900000-0000-7000-8000-000000000203';
const RETIRED = '01900000-0000-7000-8000-000000000299';

const vocabulary: TagVocabulary = {
	tags: [
		{ id: DEEP_TISSUE, name: 'Deep tissue' },
		{ id: SWEDISH, name: 'Swedish' },
		{ id: SPORTS, name: 'Sports' }
	],
	synonyms: [
		{ term: 'sports recovery', serviceTagId: SPORTS },
		{ term: 'hot stones', serviceTagId: RETIRED }
	]
};

describe('matchServiceTag', () => {
	it.each([
		['Deep tissue', DEEP_TISSUE],
		['deep TISSUE', DEEP_TISSUE],
		['Deep tissue massage', DEEP_TISSUE],
		['  Deep-tissue  ', DEEP_TISSUE],
		['Swedish massage', SWEDISH],
		['Sports recovery', SPORTS],
		['Sports recovery session', SPORTS]
	])('links "%s" to its tag', (name, tagId) => {
		expect(matchServiceTag(name, vocabulary)).toBe(tagId);
	});

	it.each(['Couples package', 'Massage', '', 'Deep tissue and Swedish'])(
		'leaves "%s" unmatched',
		(name) => {
			expect(matchServiceTag(name, vocabulary)).toBeNull();
		}
	);

	it('ignores synonyms that point at a tag no longer in the active vocabulary', () => {
		expect(matchServiceTag('Hot stones', vocabulary)).toBeNull();
	});
});

describe('normalizeServicePhrase', () => {
	it('drops punctuation and generic vertical words', () => {
		expect(normalizeServicePhrase('Swedish Massage (60 min)')).toBe('swedish 60 min');
	});
});
