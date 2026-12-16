import { fail, redirect, type Actions } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { bucketSpec, consumeRateLimit } from '$lib/server/shared/rate-limit';
import { rateLimitMessage } from '$lib/server/shared/rate-limit-message';
import { maskEmail } from '$lib/admin/mask-email';
import { clientAddressFrom } from '$lib/server/shared/client-address';
import { firstAdminAuthCode } from './auth-code';
import { adminTotpRetry } from './login-step';
import {
	ADMIN_IDLE_MS,
	clearAdminLoginChallenge,
	completeAdminLogin,
	issueAdminLoginChallenge,
	pendingAdminTotpEnrollment,
	readAdminLoginChallenge,
	safeReturnPath,
	setSessionCookie,
	totpSetupQrSvg,
	verifyAdminPassword
} from '$lib/server/modules/identity-and-access';

export const _requiredRole: Role = 'anonymous';

function adminReturnPath(value: string | null): string {
	const path = safeReturnPath(value ?? '/admin');
	const pathname = path.split(/[?#]/, 1)[0];
	if (pathname === '/admin' || (pathname?.startsWith('/admin/') && pathname !== '/admin/login')) {
		return path;
	}
	return '/admin';
}

export function load({ locals, url }) {
	const returnTo = adminReturnPath(url.searchParams.get('returnTo'));
	if (locals.auth.role === 'admin') {
		redirect(303, returnTo);
	}
	return { returnTo };
}

function clientIp(request: Request, getClientAddress: () => string): string {
	return clientAddressFrom(request.headers.get('cf-connecting-ip'), getClientAddress);
}

async function setupQrImageUrl(otpauthUrl: string): Promise<string | undefined> {
	// Served as an image, so the markup never interprets generated SVG.
	try {
		const svg = await totpSetupQrSvg(otpauthUrl);
		return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
	} catch {
		return undefined;
	}
}

export const actions: Actions = {
	password: async ({ request, cookies, url, getClientAddress }) => {
		const db = getDb();
		const now = new Date();
		const data = await request.formData();
		const returnTo = adminReturnPath(String(data.get('returnTo') ?? '/admin'));

		const limited =
			process.env.ALLOW_DEV_HELPERS === '1'
				? { ok: true as const, value: undefined }
				: await consumeRateLimit(
						db,
						bucketSpec('auth_login'),
						`ip:${clientIp(request, getClientAddress)}`,
						now
					);
		if (!limited.ok) {
			return fail(429, { message: rateLimitMessage(limited.error) });
		}

		const email = String(data.get('email') ?? '').trim();
		const password = String(data.get('password') ?? '');
		const fieldErrors: { email?: string; password?: string } = {};
		if (!email) fieldErrors.email = 'Enter your email.';
		if (!password) fieldErrors.password = 'Enter your password.';
		if (fieldErrors.email || fieldErrors.password) {
			return fail(422, {
				fieldErrors,
				message: fieldErrors.email ?? fieldErrors.password
			});
		}

		const result = await verifyAdminPassword(db, { email, password });

		if (!result.ok) {
			return fail(403, { message: 'Invalid email or password.' });
		}

		const secure = url.protocol === 'https:';
		if (result.value.needsEnrollment && result.value.enrollment) {
			issueAdminLoginChallenge(
				cookies,
				{
					userId: result.value.userId,
					email: result.value.email,
					purpose: 'enroll',
					pendingSecretBase64: result.value.enrollment.secret.toString('base64'),
					backupCodes: result.value.enrollment.backupCodes
				},
				now,
				secure
			);
			const qrImageUrl = await setupQrImageUrl(result.value.enrollment.otpauthUrl);
			return {
				step: 'enroll' as const,
				returnTo,
				maskedEmail: maskEmail(result.value.email),
				otpauthUrl: result.value.enrollment.otpauthUrl,
				qrImageUrl,
				secretBase32: result.value.enrollment.secretBase32,
				backupCodes: result.value.enrollment.backupCodes
			};
		}

		issueAdminLoginChallenge(
			cookies,
			{
				userId: result.value.userId,
				email: result.value.email,
				purpose: 'verify'
			},
			now,
			secure
		);
		return { step: 'totp' as const, returnTo, maskedEmail: maskEmail(result.value.email) };
	},

	totp: async ({ request, cookies, url, getClientAddress }) => {
		const db = getDb();
		const now = new Date();
		const data = await request.formData();
		const returnTo = adminReturnPath(String(data.get('returnTo') ?? '/admin'));
		const challenge = readAdminLoginChallenge(cookies, now);
		if (!challenge) {
			return fail(403, { message: 'Your login session expired. Start again.' });
		}

		const limited =
			process.env.ALLOW_DEV_HELPERS === '1'
				? { ok: true as const, value: undefined }
				: await consumeRateLimit(
						db,
						bucketSpec('admin_totp_verify'),
						`admin:${challenge.userId}`,
						now
					);
		const maskedEmail = maskEmail(challenge.email);
		const usingBackup = data.has('backupCode');
		const pendingSetup =
			challenge.purpose === 'enroll' && challenge.pendingSecretBase64
				? pendingAdminTotpEnrollment(
						challenge.email,
						Buffer.from(challenge.pendingSecretBase64, 'base64'),
						challenge.backupCodes ?? []
					)
				: null;
		const qrImageUrl = pendingSetup ? await setupQrImageUrl(pendingSetup.otpauthUrl) : undefined;
		const enrollmentView = pendingSetup
			? { ...pendingSetup, ...(qrImageUrl ? { qrImageUrl } : {}) }
			: undefined;
		const retry = (message: string, invalidField: boolean) =>
			adminTotpRetry({
				usingBackup,
				returnTo,
				maskedEmail,
				message,
				invalidField,
				...(enrollmentView ? { enrollment: enrollmentView } : {})
			});
		if (!limited.ok) {
			return fail(429, retry(rateLimitMessage(limited.error), false));
		}

		const code = firstAdminAuthCode(data.get('totpCode'), data.get('backupCode'));
		if (!code) {
			return fail(422, retry('Enter your authenticator code or a backup code.', true));
		}

		const enrollment =
			challenge.purpose === 'enroll' && challenge.pendingSecretBase64
				? {
						secret: Buffer.from(challenge.pendingSecretBase64, 'base64'),
						backupCodes: challenge.backupCodes ?? []
					}
				: undefined;

		const loginInput = {
			userId: challenge.userId,
			code,
			ipAddress: clientIp(request, getClientAddress),
			userAgent: request.headers.get('user-agent'),
			now
		};

		const result = await completeAdminLogin(
			db,
			enrollment ? { ...loginInput, enrollment } : loginInput
		);

		if (!result.ok) {
			return fail(403, retry('Invalid authenticator or backup code.', true));
		}

		clearAdminLoginChallenge(cookies);
		setSessionCookie(cookies, result.value.token, url.protocol === 'https:', ADMIN_IDLE_MS, {
			dbIdleOnly: true
		});
		redirect(303, returnTo);
	}
};
