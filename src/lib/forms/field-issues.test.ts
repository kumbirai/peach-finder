import { describe, expect, it, vi } from 'vitest';
import { focusFirstFieldIssue, issueMessageFor } from './field-issues';

describe('field-issues (PF-06)', () => {
	it('maps issues by field path', () => {
		const issues = [{ path: 'phone', message: 'Enter a valid mobile number.' }];
		expect(issueMessageFor(issues, 'phone')).toBe('Enter a valid mobile number.');
		expect(issueMessageFor(issues, 'email')).toBe('');
	});

	it('focuses the first invalid field', async () => {
		const focus = vi.fn();
		await focusFirstFieldIssue(
			[
				{ path: 'phone', message: 'Bad number' },
				{ path: 'email', message: 'Bad email' }
			],
			focus
		);
		expect(focus).toHaveBeenCalledWith('phone');
	});
});
