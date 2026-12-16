import type { Cookies } from '@sveltejs/kit';
import { SESSION_IDLE_MS } from '../domain/session-policy';

export const SESSION_COOKIE = 'pf_session';

export type SessionCookieOptions = {
	/** Rely on DB idle expiry only — cookie survives until the browser closes. */
	dbIdleOnly?: boolean;
};

export function setSessionCookie(
	cookies: Cookies,
	token: string,
	secure: boolean,
	maxAgeMs: number = SESSION_IDLE_MS,
	options?: SessionCookieOptions
): void {
	cookies.set(SESSION_COOKIE, token, {
		path: '/',
		httpOnly: true,
		secure,
		sameSite: 'lax',
		...(options?.dbIdleOnly ? {} : { maxAge: maxAgeMs / 1000 })
	});
	cookies.set(RETURNING_VISITOR_COOKIE, '1', {
		path: '/',
		httpOnly: true,
		secure,
		sameSite: 'lax',
		maxAge: RETURNING_VISITOR_MAX_AGE_SECONDS
	});
}

/**
 * Marks a browser that has signed in before. It carries no identity; it only decides whether a
 * signed-out visitor's gated action opens on "Sign in" or "Create account" (H-09).
 */
export const RETURNING_VISITOR_COOKIE = 'pf_returning';
const RETURNING_VISITOR_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

export function isReturningVisitor(cookies: Cookies): boolean {
	return cookies.get(RETURNING_VISITOR_COOKIE) === '1';
}

/** A deleted account no longer exists to sign in to. */
export function forgetReturningVisitor(cookies: Cookies): void {
	cookies.delete(RETURNING_VISITOR_COOKIE, { path: '/' });
}

export function clearSessionCookie(cookies: Cookies): void {
	cookies.delete(SESSION_COOKIE, { path: '/' });
}
