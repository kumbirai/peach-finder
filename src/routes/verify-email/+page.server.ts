import { fail, redirect, type Actions } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { bucketSpec, consumeRateLimit } from '$lib/server/shared/rate-limit';
import { rateLimitMessage } from '$lib/server/shared/rate-limit-message';
import { recordFirstMessage } from '$lib/server/shared/journey-metrics';
import {
	isEmailVerified,
	requestFreshVerificationEmail,
	safeReturnPath,
	verificationReturnPath,
	verifyEmailToken
} from '$lib/server/modules/identity-and-access';
import { releaseHeldMessagesForUser } from '$lib/server/modules/direct-messaging';

export const _requiredRole: Role = 'anonymous';

function clientIp(request: Request): string {
	return request.headers.get('cf-connecting-ip') ?? '127.0.0.1';
}

export async function load({ url, locals }) {
	const userId = locals.auth.userId;
	const alreadyVerified = userId ? await isEmailVerified(getDb(), userId) : false;
	return {
		token: url.searchParams.get('token'),
		returnTo: safeReturnPath(url.searchParams.get('returnTo') ?? '/messages'),
		alreadyVerified
	};
}

export const actions: Actions = {
	confirm: async ({ request, cookies }) => {
		const db = getDb();
		const now = new Date();
		const data = await request.formData();
		const token = String(data.get('token') ?? '');

		const limited =
			process.env.ALLOW_DEV_HELPERS === '1'
				? { ok: true as const, value: undefined }
				: await consumeRateLimit(db, bucketSpec('verify_email'), `ip:${clientIp(request)}`, now);
		if (!limited.ok) {
			return fail(429, { message: rateLimitMessage(limited.error) });
		}

		const result = await verifyEmailToken(db, token, now, crypto.randomUUID());
		if (!result.ok) {
			return fail(404, { message: 'This verification link is invalid or expired.' });
		}

		const released = await releaseHeldMessagesForUser(
			db,
			result.value.userId,
			now,
			crypto.randomUUID()
		);
		if (released > 0) recordFirstMessage(cookies, now, data.get('viewport'));

		const returnTo = String(data.get('returnTo') ?? '/messages');
		redirect(303, verificationReturnPath(returnTo, released > 0));
	},
	resend: async ({ request }) => {
		const db = getDb();
		const now = new Date();
		const data = await request.formData();
		const email = String(data.get('email') ?? '');

		const limited =
			process.env.ALLOW_DEV_HELPERS === '1'
				? { ok: true as const, value: undefined }
				: await consumeRateLimit(db, bucketSpec('verify_email'), `ip:${clientIp(request)}`, now);
		if (!limited.ok) {
			return fail(429, {
				message: rateLimitMessage(limited.error),
				email,
				scope: 'resend' as const
			});
		}

		const result = await requestFreshVerificationEmail(db, email, now);
		if (!result.ok) {
			const message =
				result.error.kind === 'validation_failed'
					? (result.error.issues[0]?.message ?? 'Enter a valid email address.')
					: 'Enter a valid email address.';
			return fail(422, { message, email, scope: 'resend' as const });
		}

		return {
			resent: true,
			email,
			scope: 'resend' as const,
			message: 'If that account still needs verification, we sent a fresh email.'
		};
	}
};
