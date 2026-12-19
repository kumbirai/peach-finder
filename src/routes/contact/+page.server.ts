import { fail, type Actions } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { bucketSpec, consumeRateLimit } from '$lib/server/shared/rate-limit';
import { rateLimitMessage } from '$lib/server/shared/rate-limit-message';
import { submitSupportContact } from '$lib/server/modules/platform-configuration';

export const _requiredRole: Role = 'anonymous';

function clientIp(request: Request): string {
	return request.headers.get('cf-connecting-ip') ?? '127.0.0.1';
}

export const actions: Actions = {
	default: async ({ request }) => {
		const db = getDb();
		const now = new Date();
		const data = await request.formData();

		const limited =
			process.env.ALLOW_DEV_HELPERS === '1'
				? { ok: true as const, value: undefined }
				: await consumeRateLimit(
						db,
						bucketSpec('support_contact'),
						`ip:${clientIp(request)}`,
						now
					);
		if (!limited.ok) {
			return fail(429, { message: rateLimitMessage(limited.error) });
		}

		const result = await submitSupportContact({
			name: String(data.get('name') ?? ''),
			email: String(data.get('email') ?? ''),
			message: String(data.get('message') ?? ''),
			honeypot: String(data.get('company') ?? '')
		});

		if (!result.ok) {
			if (result.error.kind === 'validation_failed') {
				return fail(422, { issues: result.error.issues });
			}
			return fail(503, {
				message: 'We could not send your message right now. Please try again in a few minutes.'
			});
		}

		return { sent: true as const };
	}
};