import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Google OAuth routes', () => {
	it('pins the start route to secure OAuth flow cookies on HTTPS', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/api/identity/oauth/google/start/+server.ts'),
			'utf8'
		);
		expect(source).toContain('oauthCookieSecure(url)');
		expect(source).toContain('setOAuthFlowCookies');
		expect(source).not.toContain('secure: false');
	});

	it('issues the seeker session through setSessionCookie after callback', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/api/identity/oauth/google/callback/+server.ts'),
			'utf8'
		);
		expect(source).toContain('setSessionCookie(cookies, token, oauthCookieSecure(url))');
		expect(source).not.toContain('SESSION_COOKIE');
	});
});