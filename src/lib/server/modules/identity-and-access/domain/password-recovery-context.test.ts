import { describe, expect, it } from 'vitest';
import {
	parsePasswordRecoveryContext,
	passwordRecoveryQuery,
	signInAfterResetHref
} from './password-recovery-context';

describe('password recovery context', () => {
	it('round-trips contact intent in query strings', () => {
		const url = new URL(
			'https://pf.test/forgot-password?returnTo=%2Fmessages%2Fcompose%2Fabc&action=message&providerProfileId=01900000-0000-7000-8000-000000000101'
		);
		const context = parsePasswordRecoveryContext(url);
		expect(context.returnTo).toBe('/messages/compose/abc');
		expect(context.action).toBe('message');
		expect(context.providerProfileId).toBe('01900000-0000-7000-8000-000000000101');
		expect(signInAfterResetHref(context)).toContain('reset=1');
		expect(passwordRecoveryQuery(context)).toContain('returnTo=');
	});
});
