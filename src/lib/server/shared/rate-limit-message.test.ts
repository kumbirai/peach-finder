import { describe, expect, it } from 'vitest';
import { formatRetryWait, rateLimitMessage } from './rate-limit-message';

describe('formatRetryWait', () => {
	it.each([
		[0, '1 second'],
		[1, '1 second'],
		[45, '45 seconds'],
		[59.2, '1 minute'],
		[60, '1 minute'],
		[61, '2 minutes'],
		[720, '12 minutes'],
		[900, '15 minutes']
	])('%s seconds reads "%s"', (seconds, expected) => {
		expect(formatRetryWait(seconds)).toBe(expected);
	});
});

describe('rateLimitMessage', () => {
	it('names the wait and an alternative', () => {
		expect(
			rateLimitMessage({ kind: 'rate_limited', retryAfterSeconds: 700 }, 'reset your password')
		).toBe('Too many attempts. Try again in 12 minutes, or reset your password.');
	});

	it('falls back to a minute when the error carries no wait', () => {
		expect(rateLimitMessage({ kind: 'not_found', resource: 'user' })).toBe(
			'Too many attempts. Try again in 1 minute.'
		);
	});
});
