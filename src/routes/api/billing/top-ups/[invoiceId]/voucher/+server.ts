import { json, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { publicAppOrigin } from '$lib/server/env';
import {
	createPaymentAdapters,
	redeemVoucherForOwner,
	VOUCHER_ISSUERS
} from '$lib/server/modules/listing-billing';
import { success, useCaseErrorToHttp } from '$lib/server/shared/api';
import { clientAddressFrom } from '$lib/server/shared/client-address';

export const _requiredRole: Role = 'provider';

const BodySchema = z.object({
	issuer: z.enum(VOUCHER_ISSUERS),
	pin: z.string().min(1).max(40)
});

/**
 * Redeems a prepaid voucher against an open invoice (billing LLD §13.5). The PIN is bearer value:
 * it goes to the issuer and nowhere else — not into logs, storage or the response.
 */
export const POST: RequestHandler = async ({ locals, request, params, getClientAddress }) => {
	const body = BodySchema.safeParse(await request.json().catch(() => ({})));
	if (!body.success) {
		const http = useCaseErrorToHttp({
			kind: 'validation_failed',
			issues: body.error.issues.map((issue) => ({
				path: issue.path.join('.'),
				message: issue.path[0] === 'pin' ? 'Enter the voucher PIN.' : 'Choose a voucher type.'
			}))
		});
		return json(http.body, { status: http.status });
	}

	const result = await redeemVoucherForOwner(
		getDb(),
		createPaymentAdapters(publicAppOrigin()),
		locals.auth.userId!,
		{
			invoiceId: params.invoiceId!,
			issuer: body.data.issuer,
			pin: body.data.pin,
			clientIp: clientAddressFrom(request.headers.get('cf-connecting-ip'), getClientAddress),
			now: new Date(),
			correlationId: locals.correlationId
		}
	);
	if (!result.ok) {
		const http = useCaseErrorToHttp(result.error);
		return json(http.body, { status: http.status });
	}
	return json(success(result.value));
};
