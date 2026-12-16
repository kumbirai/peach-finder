import { describe, expect, it } from 'vitest';
import { requestFreshVerificationEmail } from './auth-commands';

describe('requestFreshVerificationEmail', () => {
	it('rejects an invalid email before looking up an account', async () => {
		const result = await requestFreshVerificationEmail({} as never, 'not-an-email', new Date());
		expect(result.ok).toBe(false);
		if (!result.ok && result.error.kind === 'validation_failed') {
			expect(result.error.issues[0]?.path).toBe('email');
		} else {
			throw new Error('expected a validation failure');
		}
	});
});
