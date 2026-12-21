import { redirect, type RequestHandler } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import {
	completeOAuthSignIn,
	exchangeGoogleCode,
	oauthFailureRedirect,
	signInFromStoredOauthState,
	fetchGoogleUserInfo,
	isGoogleOAuthConfigured,
	oauthPkceCookieName,
	oauthStateCookieName
} from '$lib/server/modules/identity-and-access';
import type { OAuthFlowCookiePayload } from '$lib/server/modules/identity-and-access/infra/oauth-flow';

export const _requiredRole: Role = 'anonymous';

export const GET: RequestHandler = async (event) => {
	const { url, cookies } = event;
	const code = url.searchParams.get('code');
	const state = url.searchParams.get('state');
	const stored = cookies.get(oauthStateCookieName());
	const verifier = cookies.get(oauthPkceCookieName());

	if (!isGoogleOAuthConfigured() || !code || !state || !stored || !verifier) {
		return redirect(303, signInFromStoredOauthState(stored));
	}

	let parsed: OAuthFlowCookiePayload;
	try {
		parsed = JSON.parse(stored) as OAuthFlowCookiePayload;
	} catch {
		return redirect(303, signInFromStoredOauthState(stored));
	}

	if (parsed.state !== state) {
		return redirect(303, signInFromStoredOauthState(stored));
	}

	cookies.delete(oauthStateCookieName(), { path: '/' });
	cookies.delete(oauthPkceCookieName(), { path: '/' });

	const db = getDb();

	try {
		const tokens = await exchangeGoogleCode(code, verifier);
		const profile = await fetchGoogleUserInfo(tokens.access_token);
		return await completeOAuthSignIn(event, db, parsed, {
			provider: 'google',
			subject: profile.sub,
			email: profile.email,
			emailVerified: profile.email_verified,
			displayName: profile.name || profile.email.split('@')[0] || 'User'
		});
	} catch {
		return oauthFailureRedirect(stored, parsed);
	}
};
