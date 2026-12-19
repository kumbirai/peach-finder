import { fail, redirect, type Actions, type Cookies } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import type { UserId } from '$lib/server/shared/ids';
import { getDb } from '$lib/server/db';
import { getPublicProfile, parseProviderProfileId } from '$lib/server/modules/provider-profile';
import { bucketSpec, consumeRateLimit } from '$lib/server/shared/rate-limit';
import { rateLimitMessage } from '$lib/server/shared/rate-limit-message';
import {
	buildPostAuthRedirect,
	createSession,
	isAppleOAuthConfigured,
	isGoogleOAuthConfigured,
	isReturningVisitor,
	loginPassword,
	parseGatedAction,
	registerSeeker,
	resolveCapabilities,
	safeReturnPath,
	setSessionCookie
} from '$lib/server/modules/identity-and-access';

export const _requiredRole: Role = 'anonymous';

/** The provider a gated action is about, shown at the top so the seeker keeps context (H-09). */
async function loadActionContext(
	providerProfileId: string | null,
	auth: App.Locals['auth']
): Promise<{ displayName: string; photoUrl: string | null } | null> {
	if (!providerProfileId) return null;
	const parsed = parseProviderProfileId(providerProfileId);
	if (!parsed.ok) return null;
	const profile = await getPublicProfile(getDb(), parsed.value, auth);
	if (!profile.ok) return null;
	const primary =
		profile.value.photos.find((photo) => photo.isPrimary) ?? profile.value.photos[0] ?? null;
	return { displayName: profile.value.displayName, photoUrl: primary?.url ?? null };
}

export async function load({ url, cookies, locals }) {
	const returnTo = safeReturnPath(url.searchParams.get('returnTo') ?? '/');
	if (locals.auth.role !== 'anonymous') {
		redirect(303, returnTo);
	}
	const action = parseGatedAction(url.searchParams.get('action'));
	const providerProfileId = url.searchParams.get('providerProfileId');
	const flow = url.searchParams.get('flow');
	// Most first-time visitors who tap a gated action have no account yet (H-09).
	const signUpFirst =
		flow === 'sign-up' || (flow == null && action != null && !isReturningVisitor(cookies));

	return {
		returnTo,
		action,
		providerProfileId,
		actionContext: action ? await loadActionContext(providerProfileId, locals.auth) : null,
		initialMode: signUpFirst ? ('sign-up' as const) : ('sign-in' as const),
		googleOAuth: isGoogleOAuthConfigured(),
		appleOAuth: isAppleOAuthConfigured(),
		passwordUpdated: url.searchParams.get('reset') === '1',
		oauthUnavailable: url.searchParams.get('oauth') === 'unavailable'
	};
}

function clientIp(request: Request): string {
	return request.headers.get('cf-connecting-ip') ?? '127.0.0.1';
}

async function finishAuth(input: {
	cookies: Cookies;
	request: Request;
	secure: boolean;
	userId: UserId;
	returnTo: string;
	action: ReturnType<typeof parseGatedAction>;
	providerProfileId: string | null;
	messageDraft: string | null;
}): Promise<never> {
	const db = getDb();
	const now = new Date();
	const { token } = await createSession(db, {
		userId: input.userId,
		ipAddress: clientIp(input.request),
		userAgent: input.request.headers.get('user-agent'),
		now
	});
	setSessionCookie(input.cookies, token, input.secure);
	const capabilities = await resolveCapabilities(db, input.userId);
	const redirectTo = buildPostAuthRedirect({
		returnTo: input.returnTo,
		action: input.action,
		providerProfileId: input.providerProfileId,
		messageDraft: input.messageDraft,
		isProvider: capabilities.isProvider
	});
	redirect(303, redirectTo);
}

export const actions: Actions = {
	register: async ({ request, cookies, url }) => {
		const db = getDb();
		const now = new Date();
		const data = await request.formData();
		const returnTo = safeReturnPath(String(data.get('returnTo') ?? '/'));
		const action = parseGatedAction(String(data.get('action') ?? ''));
		const providerProfileId = data.get('providerProfileId')
			? String(data.get('providerProfileId'))
			: null;
		const messageDraft = String(data.get('messageDraft') ?? '').trim() || null;

		const limited =
			process.env.ALLOW_DEV_HELPERS === '1'
				? { ok: true as const, value: undefined }
				: await consumeRateLimit(db, bucketSpec('register'), `ip:${clientIp(request)}`, now);
		if (!limited.ok) {
			return fail(429, { message: rateLimitMessage(limited.error) });
		}

		const result = await registerSeeker(
			db,
			{
				email: String(data.get('email') ?? ''),
				password: String(data.get('password') ?? ''),
				displayName: String(data.get('displayName') ?? ''),
				acceptedTerms: data.get('acceptedTerms') === 'on'
			},
			now,
			crypto.randomUUID()
		);

		if (!result.ok) {
			if (result.error.kind === 'validation_failed') {
				return fail(422, { issues: result.error.issues });
			}
			return fail(400, { message: 'Registration failed.' });
		}

		if (!result.value.accountCreated) {
			const params = new URLSearchParams({ returnTo });
			if (action) params.set('action', action);
			if (providerProfileId) params.set('providerProfileId', providerProfileId);
			redirect(303, `/sign-in?${params.toString()}`);
		}

		await finishAuth({
			cookies,
			request,
			secure: url.protocol === 'https:',
			userId: result.value.userId!,
			returnTo,
			action,
			providerProfileId,
			messageDraft
		});
	},

	login: async ({ request, cookies, url }) => {
		const db = getDb();
		const now = new Date();
		const data = await request.formData();
		const returnTo = safeReturnPath(String(data.get('returnTo') ?? '/'));
		const action = parseGatedAction(String(data.get('action') ?? ''));
		const providerProfileId = data.get('providerProfileId')
			? String(data.get('providerProfileId'))
			: null;
		const messageDraft = String(data.get('messageDraft') ?? '').trim() || null;

		const limited =
			process.env.ALLOW_DEV_HELPERS === '1'
				? { ok: true as const, value: undefined }
				: await consumeRateLimit(db, bucketSpec('auth_login'), `ip:${clientIp(request)}`, now);
		if (!limited.ok) {
			return fail(429, { message: rateLimitMessage(limited.error, 'reset your password') });
		}

		const result = await loginPassword(db, {
			email: String(data.get('email') ?? ''),
			password: String(data.get('password') ?? '')
		});

		if (!result.ok) {
			return fail(403, { message: 'Invalid email or password.' });
		}

		await finishAuth({
			cookies,
			request,
			secure: url.protocol === 'https:',
			userId: result.value.userId,
			returnTo,
			action,
			providerProfileId,
			messageDraft
		});
	}
};
