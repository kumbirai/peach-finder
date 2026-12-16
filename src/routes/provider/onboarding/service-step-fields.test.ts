import { describe, expect, it } from 'vitest';
import { draftNumber, nextServiceStepFields, type ServiceStepFields } from './service-step-fields';

const filled: ServiceStepFields = {
	name: 'Deep tissue',
	durationMinutes: 60,
	priceRands: 450,
	tagIds: ['tag-deep']
};

const blank: ServiceStepFields = {
	name: '',
	durationMinutes: 60,
	priceRands: undefined,
	tagIds: []
};

describe('nextServiceStepFields', () => {
	it('keeps the in-progress service when a tag proposal reloads the step', () => {
		expect(
			nextServiceStepFields({
				proposalOnly: true,
				current: filled,
				loaded: blank,
				tagChoiceSent: false,
				matchedTagId: 'tag-deep'
			})
		).toEqual(filled);
	});

	it('keeps unsaved edits to an existing service when a tag proposal reloads the step', () => {
		const edited = { ...filled, name: 'Deep tissue (90 min)', priceRands: 600 };
		expect(
			nextServiceStepFields({
				proposalOnly: true,
				current: edited,
				loaded: filled,
				tagChoiceSent: false,
				matchedTagId: 'tag-deep'
			})
		).toEqual(edited);
	});

	it('loads the saved service when a proposal flash arrives on a fresh page with nothing typed', () => {
		expect(
			nextServiceStepFields({
				proposalOnly: true,
				current: blank,
				loaded: filled,
				tagChoiceSent: false,
				matchedTagId: 'tag-deep'
			})
		).toEqual(filled);
	});

	it('selects the catalog tag that matches a loaded service name', () => {
		expect(
			nextServiceStepFields({
				proposalOnly: false,
				current: filled,
				loaded: { name: 'Deep tissue', durationMinutes: 60, priceRands: 450, tagIds: [] },
				tagChoiceSent: false,
				matchedTagId: 'tag-deep'
			}).tagIds
		).toEqual(['tag-deep']);
	});

	it('does not re-select a matching tag the provider removed before a failed save', () => {
		expect(
			nextServiceStepFields({
				proposalOnly: false,
				current: filled,
				loaded: { name: 'Deep tissue', durationMinutes: 60, priceRands: 450, tagIds: [] },
				tagChoiceSent: true,
				matchedTagId: 'tag-deep'
			}).tagIds
		).toEqual([]);
	});
});

describe('draftNumber', () => {
	it('keeps a blank draft field blank instead of 0', () => {
		expect(draftNumber('')).toBeUndefined();
		expect(draftNumber('  ')).toBeUndefined();
		expect(draftNumber(undefined)).toBeUndefined();
	});

	it('reads numbers and rejects non-numeric text', () => {
		expect(draftNumber('450')).toBe(450);
		expect(draftNumber(90)).toBe(90);
		expect(draftNumber('abc')).toBeUndefined();
	});
});
