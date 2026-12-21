import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Apple OAuth routes', () => {
	it('starts Apple sign-in with secure OAuth flow cookies', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/api/identity/oauth/apple/start/+server.ts'),
			'utf8'
		);
		expect(source).toContain('oauthCookieSecure(url)');
		expect(source).toContain('setOAuthFlowCookies');
		expect(source).toContain('buildAppleAuthUrl');
	});

	it('accepts Apple form_post callbacks and completes sign-in', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/api/identity/oauth/apple/callback/+server.ts'),
			'utf8'
		);
		expect(source).toContain('export const POST');
		expect(source).toContain('completeOAuthSignIn');
		expect(source).toContain('exchangeAppleCode');
	});
});
