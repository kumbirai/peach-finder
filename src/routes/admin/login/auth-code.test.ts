import { describe, expect, it } from 'vitest';
import { firstAdminAuthCode } from './auth-code';

describe('firstAdminAuthCode', () => {
	it('uses a backup code when the authenticator field is submitted empty', () => {
		expect(firstAdminAuthCode('', 'ab12cd34ef')).toBe('ab12cd34ef');
	});

	it('prefers the authenticator code when both are filled', () => {
		expect(firstAdminAuthCode('123456', 'ab12cd34ef')).toBe('123456');
	});

	it('ignores whitespace and reports both empty', () => {
		expect(firstAdminAuthCode('   ', '  ')).toBe('');
		expect(firstAdminAuthCode(null, null)).toBe('');
	});
});
