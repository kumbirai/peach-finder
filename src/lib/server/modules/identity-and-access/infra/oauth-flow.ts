import type { Cookies } from '@sveltejs/kit';
import { createHash, randomBytes } from 'node:crypto';
import { PRODUCTION_APP_ORIGIN, REGISTERED_DOMAIN } from '../../../../seo/site';

const OAUTH_STATE_COOKIE = 'pf_oauth_state';
const OAUTH_PKCE_COOKIE = 'pf_oauth_pkce';

export function oauthStateCookieName(): string {
	return OAUTH_STATE_COOKIE;
}

export function oauthPkceCookieName(): string {
	return OAUTH_PKCE_COOKIE;
}

export function productionOAuthRedirectUris(callbackPath: string): string[] {
	return [PRODUCTION_APP_ORIGIN, `https://www.${REGISTERED_DOMAIN}`].map(
		(origin) => `${origin}${callbackPath}`
	);
}

export function oauthRedirectUri(callbackPath: string, origin: string): string {
	return `${origin.replace(/\/$/, '')}${callbackPath}`;
}

export function oauthCookieSecure(url: URL): boolean {
	return url.protocol === 'https:';
}

export type OAuthFlowCookiePayload = {
	state: string;
	returnTo: string;
	action: string;
	providerProfileId: string;
	messageDraft?: string;
};

export function setOAuthFlowCookies(
	cookies: Cookies,
	payload: OAuthFlowCookiePayload,
	verifier: string,
	secure: boolean
): void {
	const options = {
		path: '/',
		httpOnly: true,
		sameSite: 'lax' as const,
		maxAge: 600,
		secure
	};
	cookies.set(oauthStateCookieName(), JSON.stringify(payload), options);
	cookies.set(oauthPkceCookieName(), verifier, options);
}

export function newOAuthState(): string {
	return randomBytes(24).toString('hex');
}

export function newPkceVerifier(): string {
	return randomBytes(32).toString('base64url');
}

export function pkceChallenge(verifier: string): string {
	return createHash('sha256').update(verifier).digest('base64url');
}
