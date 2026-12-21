import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { PRODUCTION_APP_ORIGIN } from '../../../../seo/site';
import {
	APPLE_OAUTH_CALLBACK_PATH,
	appleDisplayName,
	appleEmailVerified,
	appleOAuthDomains,
	appleOAuthReturnUrls,
	appleRedirectUri,
	buildAppleAuthUrl,
	buildAppleClientSecret,
	isAppleOAuthConfigured,
	parseAppleIdToken
} from './oauth-apple';

describe('Apple OAuth for peach-finder.com', () => {
	it('advertises production return URLs and domains for Apple Developer', () => {
		expect(appleOAuthReturnUrls()).toEqual([
			`https://peach-finder.com${APPLE_OAUTH_CALLBACK_PATH}`,
			`https://www.peach-finder.com${APPLE_OAUTH_CALLBACK_PATH}`
		]);
		expect(appleOAuthDomains()).toEqual(['peach-finder.com', 'www.peach-finder.com']);
	});

	it('builds the authorize URL with form_post for web Sign in with Apple', () => {
		vi.stubEnv('APPLE_CLIENT_ID', 'com.peachfinder.web');
		const url = buildAppleAuthUrl({
			state: 'abc',
			codeChallenge: 'challenge',
			redirectUri: appleRedirectUri(PRODUCTION_APP_ORIGIN)
		});
		expect(url).toContain('https://appleid.apple.com/auth/authorize');
		expect(url).toContain('response_mode=form_post');
		expect(url).toContain('scope=name+email');
		expect(url).toContain(
			`redirect_uri=${encodeURIComponent(appleRedirectUri(PRODUCTION_APP_ORIGIN))}`
		);
		vi.unstubAllEnvs();
	});

	it('requires Services ID, team, key id, and private key to be configured', () => {
		expect(isAppleOAuthConfigured()).toBe(false);
		vi.stubEnv('APPLE_CLIENT_ID', 'com.peachfinder.web');
		vi.stubEnv('APPLE_TEAM_ID', 'TEAMID');
		vi.stubEnv('APPLE_KEY_ID', 'KEYID');
		expect(isAppleOAuthConfigured()).toBe(false);
		const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
		vi.stubEnv('APPLE_PRIVATE_KEY', privateKey.export({ type: 'pkcs8', format: 'pem' }).toString());
		expect(isAppleOAuthConfigured()).toBe(true);
		vi.unstubAllEnvs();
	});

	it('signs a client-secret JWT for the token endpoint', () => {
		const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
		vi.stubEnv('APPLE_CLIENT_ID', 'com.peachfinder.web');
		vi.stubEnv('APPLE_TEAM_ID', 'TEAMID');
		vi.stubEnv('APPLE_KEY_ID', 'KEYID');
		vi.stubEnv('APPLE_PRIVATE_KEY', privateKey.export({ type: 'pkcs8', format: 'pem' }).toString());
		const secret = buildAppleClientSecret(1_700_000_000);
		expect(secret.split('.')).toHaveLength(3);
		const payload = JSON.parse(Buffer.from(secret.split('.')[1]!, 'base64url').toString('utf8'));
		expect(payload).toMatchObject({
			iss: 'TEAMID',
			aud: 'https://appleid.apple.com',
			sub: 'com.peachfinder.web',
			iat: 1_700_000_000,
			exp: 1_700_000_000 + 86_400
		});
		vi.unstubAllEnvs();
	});

	it('parses id_token claims from Apple', () => {
		vi.stubEnv('APPLE_CLIENT_ID', 'com.peachfinder.web');
		const header = Buffer.from(JSON.stringify({ alg: 'ES256' })).toString('base64url');
		const body = Buffer.from(
			JSON.stringify({
				sub: 'apple-subject',
				email: 'seeker@privaterelay.appleid.com',
				email_verified: 'true',
				iss: 'https://appleid.apple.com',
				aud: 'com.peachfinder.web',
				exp: Math.floor(Date.now() / 1000) + 3600
			})
		).toString('base64url');
		const claims = parseAppleIdToken(`${header}.${body}.sig`);
		expect(claims.sub).toBe('apple-subject');
		expect(appleEmailVerified(claims)).toBe(true);
		expect(
			appleDisplayName({ name: { firstName: 'Sam', lastName: 'Dlamini' } }, claims.email)
		).toBe('Sam Dlamini');
		vi.unstubAllEnvs();
	});
});
