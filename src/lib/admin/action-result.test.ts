import { describe, expect, it } from 'vitest';
import {
	actionResultMessage,
	bannerFormMessage,
	fieldError,
	fieldErrorMap,
	formMessage
} from './action-result';

describe('action result readers', () => {
	it('reads a string message and ignores other payloads', () => {
		expect(actionResultMessage({ message: 'Dismissed the report.' })).toBe('Dismissed the report.');
		expect(actionResultMessage({ message: 1 })).toBeUndefined();
		expect(actionResultMessage(null)).toBeUndefined();
		expect(formMessage({ message: 'Enter a reason.' })).toBe('Enter a reason.');
		expect(formMessage({ approved: true })).toBe('');
	});

	it('keeps only string field errors', () => {
		expect(fieldErrorMap({ fieldErrors: { reason: 'Enter a reason.', note: '' } })).toEqual({
			reason: 'Enter a reason.'
		});
		expect(fieldErrorMap({ message: 'no fields' })).toEqual({});
	});

	it('keeps a page alert when the message is not already on a field', () => {
		expect(
			bannerFormMessage(
				{ message: 'Enter a reason.', fieldErrors: { reason: 'Enter a reason.' } },
				['reason', 'note', 'action']
			)
		).toBe('');
		expect(
			bannerFormMessage(
				{
					message: 'That report is not open.',
					fieldErrors: { reportId: 'That report is not open.' }
				},
				['reason', 'note', 'action']
			)
		).toBe('That report is not open.');
		expect(bannerFormMessage({ message: 'Could not dismiss this report.' }, ['note'])).toBe(
			'Could not dismiss this report.'
		);
	});

	it('shows a field error only on the matching report row', () => {
		const form = { reportId: 'report-1', fieldErrors: { action: 'Choose an action.' } };
		expect(fieldError(form, 'action', { key: 'reportId', value: 'report-1' })).toBe(
			'Choose an action.'
		);
		expect(fieldError(form, 'action', { key: 'reportId', value: 'report-2' })).toBe('');
		expect(fieldError(form, 'reason')).toBe('');
	});
});
