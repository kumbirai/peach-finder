import { describe, expect, it } from 'vitest';
import { mergeConfigDrafts } from './config-drafts';

describe('mergeConfigDrafts', () => {
	it('starts from the stored values on first load', () => {
		expect(mergeConfigDrafts({}, { a: '1', b: '2' }, {})).toEqual({ a: '1', b: '2' });
	});

	it('keeps unsaved edits when an unrelated action reloads the same values', () => {
		const stored = { 'billing.price': '99', 'trial.days': '14' };
		expect(
			mergeConfigDrafts(stored, { ...stored }, { 'billing.price': '120', 'trial.days': '14' })
		).toEqual({
			'billing.price': '120',
			'trial.days': '14'
		});
	});

	it('takes the new stored value for a key that was just saved', () => {
		expect(
			mergeConfigDrafts(
				{ 'billing.price': '99', 'trial.days': '14' },
				{ 'billing.price': '120', 'trial.days': '14' },
				{ 'billing.price': '120 ', 'trial.days': '21' }
			)
		).toEqual({ 'billing.price': '120', 'trial.days': '21' });
	});

	it('drops drafts for keys that are no longer editable', () => {
		expect(mergeConfigDrafts({ a: '1', gone: 'x' }, { a: '1' }, { a: '2', gone: 'y' })).toEqual({
			a: '2'
		});
	});
});
