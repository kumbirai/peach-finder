import { json, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { publicAppOrigin } from '$lib/server/env';
import {
	createPaymentAdapters,
	PAYMENT_RAILS,
	startTopUpForOwner
} from '$lib/server/modules/listing-billing';
import { success, useCaseErrorToHttp } from '$lib/server/shared/api';

export const _requiredRole: Role = 'provider';

const BodySchema = z.object({
	lineItem: z.enum(['listing', 'featuring']),
	rail: z.enum(PAYMENT_RAILS)
});

/** FR-MONET-10: start a one-month payment for the listing or featuring on any offered rail. */
export const POST: RequestHandler = async ({ locals, request }) => {
	const body = BodySchema.safeParse(await request.json().catch(() => ({})));
	if (!body.success) {
		const http = useCaseErrorToHttp({
			kind: 'validation_failed',
			issues: body.error.issues.map((issue) => ({
				path: issue.path.join('.'),
				message: issue.message
			}))
		});
		return json(http.body, { status: http.status });
	}

	const appOrigin = publicAppOrigin();
	const result = await startTopUpForOwner(
		getDb(),
		createPaymentAdapters(appOrigin),
		locals.auth.userId!,
		{
			...body.data,
			appOrigin,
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
