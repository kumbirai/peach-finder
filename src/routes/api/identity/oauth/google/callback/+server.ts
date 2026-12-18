import { redirect, type RequestHandler } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import {
	buildPostAuthRedirect,
	createSession,
	findOAuthLink,
	createOAuthUser,
	resolveCapabilities,
	parseGatedAction,
	oauthPkceCookieName,
	oauthStateCookieName,
	oauthCookieSecure,
	oauthUnavailableSignInPath,
	exchangeGoogleCode,
	fetchGoogleUserInfo,
	isGoogleOAuthConfigured,
	setSessionCookie
} from '$lib/server/modules/identity-and-access';
import type { UserId } from '$lib/server/shared/ids';

export const _requiredRole: Role = 'anonymous';

function signInFromStored(stored: string | undefined): string {
	if (!stored) return oauthUnavailableSignInPath({});
	try {
		const parsed = JSON.parse(stored) as {
			returnTo?: string;
			action?: string;
			providerProfileId?: string;
			messageDraft?: string;
		};
		return oauthUnavailableSignInPath({
			returnTo: parsed.returnTo ?? null,
			action: parsed.action ?? null,
			providerProfileId: parsed.providerProfileId ?? null
		});
	} catch {
		return oauthUnavailableSignInPath({});
	}
}

export const GET: RequestHandler = async ({ url, cookies, request, getClientAddress }) => {
	const code = url.searchParams.get('code');
	const state = url.searchParams.get('state');
	const stored = cookies.get(oauthStateCookieName());
	const verifier = cookies.get(oauthPkceCookieName());

	if (!isGoogleOAuthConfigured() || !code || !state || !stored || !verifier) {
		redirect(303, signInFromStored(stored));
	}

	let parsed: {
		state: string;
		returnTo: string;
		action: string;
		providerProfileId: string;
		messageDraft?: string;
	};
	try {
		parsed = JSON.parse(stored) as typeof parsed;
	} catch {
		redirect(303, oauthUnavailableSignInPath({}));
	}

	if (parsed.state !== state) {
		redirect(303, signInFromStored(stored));
	}

	cookies.delete(oauthStateCookieName(), { path: '/' });
	cookies.delete(oauthPkceCookieName(), { path: '/' });

	const db = getDb();
	const now = new Date();
	let userId: UserId;

	try {
		const tokens = await exchangeGoogleCode(code, verifier);
		const profile = await fetchGoogleUserInfo(tokens.access_token);
		const link = await findOAuthLink(db, 'google', profile.sub);
		if (link) {
			userId = link.userId;
		} else {
			userId = await db.transaction(async (tx) =>
				createOAuthUser(
					tx,
					{
						provider: 'google',
						subject: profile.sub,
						email: profile.email,
						emailVerified: profile.email_verified,
						displayName: profile.name || profile.email.split('@')[0] || 'User'
					},
					now,
					crypto.randomUUID()
				)
			);
		}
	} catch {
		redirect(
			303,
			oauthUnavailableSignInPath({
				returnTo: parsed.returnTo,
				action: parsed.action,
				providerProfileId: parsed.providerProfileId
			})
		);
	}

	const { token } = await createSession(db, {
		userId,
		ipAddress: getClientAddress(),
		userAgent: request.headers.get('user-agent'),
		now
	});

	setSessionCookie(cookies, token, oauthCookieSecure(url));

	const capabilities = await resolveCapabilities(db, userId);
	const redirectTo = buildPostAuthRedirect({
		returnTo: parsed.returnTo,
		action: parseGatedAction(parsed.action || null),
		providerProfileId: parsed.providerProfileId || null,
		isProvider: capabilities.isProvider
	});
	redirect(303, redirectTo);
};
