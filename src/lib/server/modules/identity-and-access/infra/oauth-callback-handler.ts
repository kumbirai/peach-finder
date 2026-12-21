import { redirect, type RequestEvent } from '@sveltejs/kit';
import type { Database, Transaction } from '../../../db';
import { ownsProfileDb } from '../../provider-profile';
import { buildPostAuthRedirect, oauthUnavailableSignInPath } from '../domain/post-auth-redirect';
import { parseGatedAction } from '../domain/sign-in-intent';
import { setSessionCookie } from '../app/session-cookie';
import type { OAuthProfile } from './auth-commands';
import { createOAuthUser, findOAuthLink } from './auth-commands';
import type { OAuthFlowCookiePayload } from './oauth-flow';
import { oauthCookieSecure } from './oauth-flow';
import { createSession, getUserCapabilities } from './session-commands';

export async function completeOAuthSignIn(
	event: Pick<RequestEvent, 'cookies' | 'url' | 'request' | 'getClientAddress'>,
	db: Database,
	parsed: OAuthFlowCookiePayload,
	profile: OAuthProfile
): Promise<never> {
	const now = new Date();
	let userId;

	const link = await findOAuthLink(db, profile.provider, profile.subject);
	if (link) {
		userId = link.userId;
	} else {
		userId = await db.transaction(async (tx: Transaction) =>
			createOAuthUser(tx, profile, now, crypto.randomUUID())
		);
	}

	const { token } = await createSession(db, {
		userId,
		ipAddress: event.getClientAddress(),
		userAgent: event.request.headers.get('user-agent'),
		now
	});

	setSessionCookie(event.cookies, token, oauthCookieSecure(event.url));

	const isProvider = await ownsProfileDb(db, userId);
	const capabilities = await getUserCapabilities(db, userId, isProvider);
	const redirectTo = buildPostAuthRedirect({
		returnTo: parsed.returnTo,
		action: parseGatedAction(parsed.action || null),
		providerProfileId: parsed.providerProfileId || null,
		isProvider: capabilities.isProvider
	});
	return redirect(303, redirectTo);
}

export function oauthFailureRedirect(
	stored: string | undefined,
	parsed?: OAuthFlowCookiePayload
): never {
	if (parsed) {
		return redirect(
			303,
			oauthUnavailableSignInPath({
				returnTo: parsed.returnTo,
				action: parsed.action,
				providerProfileId: parsed.providerProfileId
			})
		);
	}
	return redirect(303, signInFromStoredOauthState(stored));
}

export function signInFromStoredOauthState(stored: string | undefined): string {
	if (!stored) return oauthUnavailableSignInPath({});
	try {
		const parsed = JSON.parse(stored) as OAuthFlowCookiePayload;
		return oauthUnavailableSignInPath({
			returnTo: parsed.returnTo ?? null,
			action: parsed.action ?? null,
			providerProfileId: parsed.providerProfileId ?? null
		});
	} catch {
		return oauthUnavailableSignInPath({});
	}
}
