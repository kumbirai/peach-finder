import { redirect, type RequestHandler } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import {
	appleDisplayName,
	completeOAuthSignIn,
	oauthFailureRedirect,
	signInFromStoredOauthState,
	appleEmailVerified,
	exchangeAppleCode,
	findOAuthLink,
	isAppleOAuthConfigured,
	oauthPkceCookieName,
	oauthStateCookieName,
	parseAppleIdToken,
	type AppleFirstSignInUser
} from '$lib/server/modules/identity-and-access';
import type { OAuthFlowCookiePayload } from '$lib/server/modules/identity-and-access/infra/oauth-flow';

export const _requiredRole: Role = 'anonymous';

function readAppleCallbackFields(
	url: URL,
	form: FormData | null
): { code: string | null; state: string | null; user: AppleFirstSignInUser | null } {
	const code = form?.get('code')?.toString() ?? url.searchParams.get('code');
	const state = form?.get('state')?.toString() ?? url.searchParams.get('state');
	const rawUser = form?.get('user')?.toString() ?? url.searchParams.get('user');
	let user: AppleFirstSignInUser | null = null;
	if (rawUser) {
		try {
			user = JSON.parse(rawUser) as AppleFirstSignInUser;
		} catch {
			user = null;
		}
	}
	return { code, state, user };
}

async function handleAppleCallback(event: Parameters<RequestHandler>[0]): Promise<never> {
	const { url, cookies, request } = event;
	const form =
		request.method === 'POST'
			? await request.formData().catch(() => null)
			: null;
	const { code, state, user } = readAppleCallbackFields(url, form);
	const stored = cookies.get(oauthStateCookieName());
	const verifier = cookies.get(oauthPkceCookieName());

	if (!isAppleOAuthConfigured() || !code || !state || !stored || !verifier) {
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
		const tokens = await exchangeAppleCode(code, verifier);
		const claims = parseAppleIdToken(tokens.id_token);
		if (!claims.email) {
			const existing = await findOAuthLink(db, 'apple', claims.sub);
			if (!existing) {
				throw new Error('apple email required on first sign-in');
			}
		}
		const email = claims.email ?? `${claims.sub}@apple-sign-in.invalid`;
		return await completeOAuthSignIn(event, db, parsed, {
			provider: 'apple',
			subject: claims.sub,
			email,
			emailVerified: appleEmailVerified(claims),
			displayName: appleDisplayName(user, claims.email)
		});
	} catch {
		return oauthFailureRedirect(stored, parsed);
	}
}

export const POST: RequestHandler = (event) => handleAppleCallback(event);

export const GET: RequestHandler = (event) => handleAppleCallback(event);