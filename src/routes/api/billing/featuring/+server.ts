import { json, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { publicAppOrigin } from '$lib/server/env';
import {
	createPaymentAdapters,
	PAYMENT_RAILS,
	purchaseFeaturingForOwner
} from '$lib/server/modules/listing-billing';
import { dispatchUndispatchedBillingSubscribers } from '$lib/server/modules/listing-billing/infra/dev-dispatch';
import { success, useCaseErrorToHttp } from '$lib/server/shared/api';

export const _requiredRole: Role = 'provider';

const BodySchema = z.object({ rail: z.enum(PAYMENT_RAILS).default('card') });

/** FR-MONET-05: add featuring, paying the first month on the saved card or any offered rail. */
export const POST: RequestHandler = async ({ locals, request }) => {
	const body = BodySchema.safeParse(await request.json().catch(() => ({})));
	if (!body.success) {
		const http = useCaseErrorToHttp({
			kind: 'validation_failed',
			issues: [{ path: 'rail', message: 'Choose a way to pay.' }]
		});
		return json(http.body, { status: http.status });
	}
	const db = getDb();
	const appOrigin = publicAppOrigin();
	const result = await purchaseFeaturingForOwner(
		db,
		createPaymentAdapters(appOrigin),
		locals.auth.userId!,
		{ rail: body.data.rail, appOrigin, now: new Date(), correlationId: locals.correlationId }
	);
	if (!result.ok) {
		const http = useCaseErrorToHttp(result.error);
		return json(http.body, { status: http.status });
	}
	if (process.env.ALLOW_DEV_HELPERS === '1') {
		await dispatchUndispatchedBillingSubscribers(db);
	}
	return json(success(result.value));
};
