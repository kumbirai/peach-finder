import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { json } from '@sveltejs/kit';
import { randomUUID } from 'node:crypto';
import { getDb } from '$lib/server/db';
import { bootApp } from '$lib/server/boot';
import { requiredRoleFor } from '$lib/server/rbac/route-roles';
import { rbacFailure } from '$lib/server/rbac/authorize';
import {
	ANON_COOKIE,
	SESSION_COOKIE,
	buildAuthContext,
	newAnonId
} from '$lib/server/modules/identity-and-access';
import { anonymousAuth, AuthorizationBug } from '$lib/server/shared/auth-context';
import { internalHttp } from '$lib/server/shared/api';
import { clientAddressFrom } from '$lib/server/shared/client-address';
import { log } from '$lib/server/shared/logger';
import { caughtHttpStatus, serverErrorLogFields } from '$lib/server/shared/server-error-log';
import { adminCacheHeaders } from '$lib/admin/admin-cache';

function clientIp(event: Parameters<Handle>[0]['event']): string {
	return clientAddressFrom(event.request.headers.get('cf-connecting-ip'), () =>
		event.getClientAddress()
	);
}

export const handle: Handle = async ({ event, resolve }) => {
	await bootApp();

	const correlationId = event.request.headers.get('x-correlation-id') ?? randomUUID();
	event.locals.correlationId = correlationId;

	const routeRole = requiredRoleFor(event.route.id);
	const sessionToken = event.cookies.get(SESSION_COOKIE);
	const now = new Date();

	try {
		const { auth, forbidden, unauthenticated } = await buildAuthContext({
			db: getDb(),
			sessionToken,
			routeRequiredRole: routeRole,
			ipAddress: clientIp(event),
			now
		});
		event.locals.auth = auth;

		const denied = rbacFailure({ unauthenticated, forbidden });
		if (denied) {
			const pathname = event.url.pathname;
			const api = /^\/(?:admin\/)?api(?:\/|$)/.test(pathname);
			const pageNavigation =
				!api &&
				(event.isDataRequest ||
					(['GET', 'HEAD'].includes(event.request.method) &&
						event.request.headers.get('accept')?.includes('text/html')));
			if (pageNavigation) {
				const returnTo = pathname + event.url.search;
				const adminPage = pathname === '/admin' || pathname.startsWith('/admin/');
				const signIn = `${adminPage ? '/admin/login' : '/sign-in'}?${new URLSearchParams({ returnTo })}`;
				return new Response(null, {
					status: 303,
					headers: {
						...securityHeaders(event, correlationId),
						location: unauthenticated ? signIn : '/profile?access=denied',
						'cache-control': 'no-store'
					}
				});
			}
			return json(denied.body, {
				status: denied.status,
				headers: securityHeaders(event, correlationId)
			});
		}
	} catch (error) {
		log('error', 'auth hook failed', {
			correlationId,
			err: error instanceof Error ? error.message : 'unknown'
		});
		event.locals.auth = anonymousAuth(clientIp(event));
		const mapped = internalHttp();
		return json(mapped.body, {
			status: mapped.status,
			headers: securityHeaders(event, correlationId)
		});
	}

	const method = event.request.method.toUpperCase();
	if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
		const origin = event.request.headers.get('origin');
		if (origin && origin !== event.url.origin) {
			return json(
				{ error: { code: 'FORBIDDEN', message: 'You cannot do that.', fields: null } },
				{ status: 403, headers: securityHeaders(event, correlationId) }
			);
		}
	}

	if (!event.cookies.get(ANON_COOKIE)) {
		event.cookies.set(ANON_COOKIE, newAnonId(), {
			path: '/',
			httpOnly: true,
			secure: event.url.protocol === 'https:',
			sameSite: 'lax',
			maxAge: 86_400
		});
	}

	try {
		const response = await resolve(event);
		for (const [name, value] of Object.entries(securityHeaders(event, correlationId))) {
			response.headers.set(name, value);
		}
		const cache = adminCacheHeaders(event.url.pathname);
		if (cache) {
			for (const [name, value] of Object.entries(cache)) {
				response.headers.set(name, value);
			}
		}
		return response;
	} catch (error) {
		if (error instanceof AuthorizationBug) {
			log('error', 'authorization bug', { correlationId });
			const mapped = internalHttp();
			return json(mapped.body, {
				status: mapped.status,
				headers: securityHeaders(event, correlationId)
			});
		}
		throw error;
	}
};

function securityHeaders(
	event: Parameters<Handle>[0]['event'],
	correlationId: string
): Record<string, string> {
	return {
		'x-content-type-options': 'nosniff',
		'referrer-policy': 'strict-origin-when-cross-origin',
		'permissions-policy': permissionsPolicyFor(event),
		'x-correlation-id': correlationId
	};
}

export const handleError: HandleServerError = ({ error, event, kind }) => {
	const status = caughtHttpStatus(kind, error);
	if (status >= 500) {
		log('error', 'request failed', {
			correlationId: event.locals.correlationId ?? null,
			route: event.route.id ?? null,
			status,
			...serverErrorLogFields(error)
		});
	}
	return {
		correlationId: event.locals.correlationId
	};
};

function permissionsPolicyFor(event: Parameters<Handle>[0]['event']): string {
	// A public document can navigate to Search without a full page reload.
	if (event.route.id && !/^\/(?:admin|api|media|dev)(?:\/|$)/.test(event.route.id)) {
		return 'camera=(), microphone=(), geolocation=(self)';
	}
	return 'camera=(), microphone=(), geolocation=()';
}
