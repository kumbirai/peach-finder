import { describe, expect, it } from 'vitest';
import { moderationFieldErrors } from './moderation-form';

describe('moderationFieldErrors', () => {
	it('reports every empty field in one pass', () => {
		expect(moderationFieldErrors({ action: 'unpublish', targetId: '', reason: '   ' })).toEqual({
			targetId: 'Enter the target identifier.',
			reason: 'Enter a reason before taking action.'
		});
	});

	it('rejects a malformed id without throwing', () => {
		const errors = moderationFieldErrors({
			action: 'suspend',
			targetId: 'not-a-uuid',
			reason: 'Safety concern'
		});
		expect(errors.targetId).toMatch(/valid ID/);
		expect(errors.reason).toBeUndefined();
	});

	it('accepts a complete action', () => {
		expect(
			moderationFieldErrors({
				action: 'unpublish',
				targetId: '01900000-0000-7000-8000-000000000101',
				reason: 'Photos are not of the provider'
			})
		).toEqual({});
	});
});
