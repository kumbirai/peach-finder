import { describe, expect, it } from 'vitest';
import { maskEmail } from './mask-email';

describe('maskEmail', () => {
	it('keeps the first letter and the domain', () => {
		expect(maskEmail('admin@example.com')).toBe('a•••@example.com');
	});

	it('falls back when the address is not usable', () => {
		expect(maskEmail('not-an-email')).toBe('your account');
		expect(maskEmail('')).toBe('your account');
	});
});
