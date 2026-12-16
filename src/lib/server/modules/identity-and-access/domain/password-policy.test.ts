import { describe, expect, it } from 'vitest';
import {
	passwordConfirmationIssue,
	validateDisplayName,
	validateEmail,
	validatePassword
} from './password-policy';

describe('password-policy', () => {
	it('rejects short passwords', () => {
		expect(validatePassword('short')).toMatch(/at least/);
	});

	it('accepts valid passwords', () => {
		expect(validatePassword('longenough')).toBeNull();
	});

	it('attaches a confirmation mismatch to the confirm field', () => {
		expect(passwordConfirmationIssue('longenough', 'longenough')).toBeNull();
		expect(passwordConfirmationIssue('longenough', 'different1')).toEqual({
			path: 'confirmPassword',
			message: 'Passwords do not match.'
		});
	});

	it('validates email format', () => {
		expect(validateEmail('bad')).not.toBeNull();
		expect(validateEmail('good@example.com')).toBeNull();
	});

	it('validates display name length', () => {
		expect(validateDisplayName('A')).not.toBeNull();
		expect(validateDisplayName('Amara T.')).toBeNull();
	});
});
