import { createPrivateKey, createSign } from 'node:crypto';
import { publicAppOrigin } from '../../../env';
import {
	newOAuthState,
	newPkceVerifier,
	oauthRedirectUri,
	pkceChallenge,
	productionOAuthRedirectUris
} from './oauth-flow';

export const APPLE_OAUTH_CALLBACK_PATH = '/api/identity/oauth/apple/callback';

/** Return URLs to register on the Apple Services ID for Sign in with Apple. */
export function appleOAuthReturnUrls(): string[] {
	return productionOAuthRedirectUris(APPLE_OAUTH_CALLBACK_PATH);
}

/** Primary and www website domains for the Services ID configuration. */
export function appleOAuthDomains(): string[] {
	return appleOAuthReturnUrls().map((url) => new URL(url).hostname);
}

export function appleClientId(): string | undefined {
	return process.env.APPLE_CLIENT_ID?.trim();
}

export function appleTeamId(): string | undefined {
	return process.env.APPLE_TEAM_ID?.trim();
}

export function appleKeyId(): string | undefined {
	return process.env.APPLE_KEY_ID?.trim();
}

export function applePrivateKeyPem(): string | undefined {
	const raw = process.env.APPLE_PRIVATE_KEY?.trim();
	if (!raw) return undefined;
	return raw.includes('\\n') ? raw.replace(/\\n/g, '\n') : raw;
}

export function isAppleOAuthConfigured(): boolean {
	return Boolean(appleClientId() && appleTeamId() && appleKeyId() && applePrivateKeyPem());
}

export function appleRedirectUri(origin: string = publicAppOrigin()): string {
	return oauthRedirectUri(APPLE_OAUTH_CALLBACK_PATH, origin);
}

export function buildAppleAuthUrl(input: {
	state: string;
	codeChallenge: string;
	redirectUri: string;
}): string {
	const params = new URLSearchParams({
		client_id: appleClientId()!,
		redirect_uri: input.redirectUri,
		response_type: 'code',
		response_mode: 'form_post',
		scope: 'name email',
		state: input.state,
		code_challenge: input.codeChallenge,
		code_challenge_method: 'S256'
	});
	return `https://appleid.apple.com/auth/authorize?${params.toString()}`;
}

function base64UrlJson(value: unknown): string {
	return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/** Apple client secrets are short-lived ES256 JWTs signed with the .p8 key. */
export function buildAppleClientSecret(nowSeconds = Math.floor(Date.now() / 1000)): string {
	const teamId = appleTeamId();
	const clientId = appleClientId();
	const keyId = appleKeyId();
	const privateKeyPem = applePrivateKeyPem();
	if (!teamId || !clientId || !keyId || !privateKeyPem) {
		throw new Error('Apple OAuth env is incomplete');
	}

	const header = { alg: 'ES256', kid: keyId };
	const payload = {
		iss: teamId,
		iat: nowSeconds,
		exp: nowSeconds + 60 * 60 * 24,
		aud: 'https://appleid.apple.com',
		sub: clientId
	};
	const unsigned = `${base64UrlJson(header)}.${base64UrlJson(payload)}`;
	const key = createPrivateKey(privateKeyPem);
	const signature = createSign('sha256').update(unsigned).end().sign({
		key,
		dsaEncoding: 'ieee-p1363'
	});
	return `${unsigned}.${signature.toString('base64url')}`;
}

export type AppleTokenResponse = {
	id_token: string;
	access_token?: string;
	token_type?: string;
};

export type AppleIdTokenClaims = {
	sub: string;
	email?: string;
	email_verified?: boolean | string;
	iss: string;
	aud: string;
	exp: number;
};

export type AppleFirstSignInUser = {
	name?: { firstName?: string; lastName?: string };
};

export async function exchangeAppleCode(
	code: string,
	verifier: string
): Promise<AppleTokenResponse> {
	const body = new URLSearchParams({
		client_id: appleClientId()!,
		client_secret: buildAppleClientSecret(),
		code,
		grant_type: 'authorization_code',
		redirect_uri: appleRedirectUri(),
		code_verifier: verifier
	});
	const res = await fetch('https://appleid.apple.com/auth/token', {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body
	});
	if (!res.ok) throw new Error('apple token exchange failed');
	return (await res.json()) as AppleTokenResponse;
}

export function parseAppleIdToken(idToken: string): AppleIdTokenClaims {
	const parts = idToken.split('.');
	if (parts.length !== 3 || !parts[1]) throw new Error('apple id_token malformed');
	const claims = JSON.parse(
		Buffer.from(parts[1], 'base64url').toString('utf8')
	) as AppleIdTokenClaims;
	if (claims.iss !== 'https://appleid.apple.com') throw new Error('apple id_token issuer mismatch');
	if (claims.aud !== appleClientId()) throw new Error('apple id_token audience mismatch');
	if (claims.exp * 1000 < Date.now()) throw new Error('apple id_token expired');
	if (!claims.sub) throw new Error('apple id_token missing sub');
	return claims;
}

export function appleDisplayName(
	user: AppleFirstSignInUser | null | undefined,
	email: string | undefined
): string {
	const first = user?.name?.firstName?.trim() ?? '';
	const last = user?.name?.lastName?.trim() ?? '';
	const combined = `${first} ${last}`.trim();
	if (combined) return combined;
	if (email) return email.split('@')[0] || 'User';
	return 'Apple user';
}

export function appleEmailVerified(claims: AppleIdTokenClaims): boolean {
	if (claims.email_verified === true || claims.email_verified === 'true') return true;
	return false;
}

export { newOAuthState, newPkceVerifier, pkceChallenge };
