import { redirect, type RequestHandler } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import {
	buildGoogleAuthUrl,
	googleRedirectUri,
	isGoogleOAuthConfigured,
	newOAuthState,
	newPkceVerifier,
	oauthCookieSecure,
	oauthUnavailableSignInPath,
	pkceChallenge,
	setOAuthFlowCookies
} from '$lib/server/modules/identity-and-access';

export const _requiredRole: Role = 'anonymous';

export const GET: RequestHandler = async ({ url, cookies }) => {
	const secure = oauthCookieSecure(url);
	const returnTo = url.searchParams.get('returnTo') ?? '/';
	const action = url.searchParams.get('action') ?? '';
	const providerProfileId = url.searchParams.get('providerProfileId') ?? '';
	if (!isGoogleOAuthConfigured()) {
		redirect(
			303,
			oauthUnavailableSignInPath({
				returnTo,
				action,
				providerProfileId
			})
		);
	}

	const state = newOAuthState();
	const verifier = newPkceVerifier();
	const challenge = pkceChallenge(verifier);

	setOAuthFlowCookies(
		cookies,
		{ state, returnTo, action, providerProfileId },
		verifier,
		secure
	);

	const authUrl = buildGoogleAuthUrl({
		state,
		codeChallenge: challenge,
		redirectUri: googleRedirectUri()
	});
	redirect(302, authUrl);
};
