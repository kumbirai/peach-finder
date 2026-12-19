import type { Cookies } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';
import { PRODUCTION_APP_ORIGIN } from '../../../../seo/site';
import {
	oauthCookieSecure,
	oauthStateCookieName,
	setOAuthFlowCookies
} from './oauth-flow';
import {
	GOOGLE_OAUTH_CALLBACK_PATH,
	googleOAuthAuthorizedOrigins,
	googleOAuthRedirectUris,
	googleRedirectUri,
	isGoogleOAuthConfigured
} from './oauth-google';

describe('Google OAuth for peach-finder.com', () => {
	it('advertises production origins and redirect URIs for Google Cloud Console', () => {
		expect(googleOAuthAuthorizedOrigins()).toEqual([
			'https://peach-finder.com',
			'https://www.peach-finder.com'
		]);
		expect(googleOAuthRedirectUris()).toEqual([
			`https://peach-finder.com${GOOGLE_OAUTH_CALLBACK_PATH}`,
			`https://www.peach-finder.com${GOOGLE_OAUTH_CALLBACK_PATH}`
		]);
	});

	it('builds the live redirect_uri from PUBLIC_APP_ORIGIN', () => {
		expect(googleRedirectUri(PRODUCTION_APP_ORIGIN)).toBe(
			`https://peach-finder.com${GOOGLE_OAUTH_CALLBACK_PATH}`
		);
	});

	it('treats OAuth as configured only when both client env vars are set', () => {
		expect(isGoogleOAuthConfigured()).toBe(false);
		vi.stubEnv('GOOGLE_CLIENT_ID', 'apps.googleusercontent.com');
		expect(isGoogleOAuthConfigured()).toBe(false);
		vi.stubEnv('GOOGLE_CLIENT_SECRET', 'secret');
		expect(isGoogleOAuthConfigured()).toBe(true);
		vi.unstubAllEnvs();
	});

	it('marks OAuth state cookies secure on HTTPS requests', () => {
		expect(oauthCookieSecure(new URL('http://127.0.0.1:5173/oauth'))).toBe(false);
		expect(oauthCookieSecure(new URL('https://peach-finder.com/oauth'))).toBe(true);
	});

	it('sets PKCE and state cookies with a shared secure flag', () => {
		const set = vi.fn();
		const cookies = { set } as unknown as Cookies;
		setOAuthFlowCookies(
			cookies,
			{ state: 'st', returnTo: '/', action: '', providerProfileId: '' },
			'verifier',
			true
		);
		expect(set).toHaveBeenCalledTimes(2);
		expect(set.mock.calls[0]?.[0]).toBe(oauthStateCookieName());
		expect(set.mock.calls[0]?.[2]).toMatchObject({ secure: true, httpOnly: true, sameSite: 'lax' });
	});
});