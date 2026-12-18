import type { Cookies } from '@sveltejs/kit';
import { createHash, randomBytes } from 'node:crypto';
import { PRODUCTION_APP_ORIGIN, REGISTERED_DOMAIN } from '../../../../seo/site';
import { publicAppOrigin } from '../../../env';

/** Path segment registered in Google Cloud Console as an authorized redirect URI. */
export const GOOGLE_OAUTH_CALLBACK_PATH = '/api/identity/oauth/google/callback';

/** Origins to list under Authorized JavaScript origins in Google Cloud Console. */
export const GOOGLE_OAUTH_AUTHORIZED_ORIGINS = [
	PRODUCTION_APP_ORIGIN,
	`https://www.${REGISTERED_DOMAIN}`
] as const;

export function googleOAuthRedirectUris(): string[] {
	return GOOGLE_OAUTH_AUTHORIZED_ORIGINS.map((origin) => `${origin}${GOOGLE_OAUTH_CALLBACK_PATH}`);
}

const OAUTH_STATE_COOKIE = 'pf_oauth_state';
const OAUTH_PKCE_COOKIE = 'pf_oauth_pkce';

export function oauthStateCookieName(): string {
	return OAUTH_STATE_COOKIE;
}

export function oauthPkceCookieName(): string {
	return OAUTH_PKCE_COOKIE;
}

export function googleClientId(): string | undefined {
	return process.env.GOOGLE_CLIENT_ID;
}

export function googleClientSecret(): string | undefined {
	return process.env.GOOGLE_CLIENT_SECRET;
}

export function isGoogleOAuthConfigured(): boolean {
	return Boolean(googleClientId() && googleClientSecret());
}

export function buildGoogleAuthUrl(input: {
	state: string;
	codeChallenge: string;
	redirectUri: string;
}): string {
	const params = new URLSearchParams({
		client_id: googleClientId()!,
		redirect_uri: input.redirectUri,
		response_type: 'code',
		scope: 'openid email profile',
		state: input.state,
		code_challenge: input.codeChallenge,
		code_challenge_method: 'S256',
		access_type: 'online',
		prompt: 'select_account'
	});
	return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function googleRedirectUri(origin: string = publicAppOrigin()): string {
	return `${origin.replace(/\/$/, '')}${GOOGLE_OAUTH_CALLBACK_PATH}`;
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

export type GoogleTokenResponse = {
	access_token: string;
	id_token: string;
	token_type: string;
};

export type GoogleUserInfo = {
	sub: string;
	email: string;
	email_verified: boolean;
	name: string;
};

export async function exchangeGoogleCode(
	code: string,
	verifier: string
): Promise<GoogleTokenResponse> {
	const body = new URLSearchParams({
		client_id: googleClientId()!,
		client_secret: googleClientSecret()!,
		code,
		grant_type: 'authorization_code',
		redirect_uri: googleRedirectUri(),
		code_verifier: verifier
	});
	const res = await fetch('https://oauth2.googleapis.com/token', {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body
	});
	if (!res.ok) throw new Error('google token exchange failed');
	return (await res.json()) as GoogleTokenResponse;
}

export async function fetchGoogleUserInfo(accessToken: string): Promise<GoogleUserInfo> {
	const res = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
		headers: { authorization: `Bearer ${accessToken}` }
	});
	if (!res.ok) throw new Error('google userinfo failed');
	return (await res.json()) as GoogleUserInfo;
}
