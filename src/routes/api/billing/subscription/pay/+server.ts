import { json, type RequestHandler } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { publicAppOrigin } from '$lib/server/env';
import { createPaymentAdapters, startTopUpForOwner } from '$lib/server/modules/listing-billing';
import { dispatchUndispatchedBillingSubscribers } from '$lib/server/modules/listing-billing/infra/dev-dispatch';
import { success, useCaseErrorToHttp } from '$lib/server/shared/api';

export const _requiredRole: Role = 'provider';

/** Pay for a listing month with the saved card now (grace, unpublished, or ahead of renewal). */
export const POST: RequestHandler = async ({ locals }) => {
	const db = getDb();
	const appOrigin = publicAppOrigin();
	const result = await startTopUpForOwner(
		db,
		createPaymentAdapters(appOrigin),
		locals.auth.userId!,
		{
			lineItem: 'listing',
			rail: 'card',
			appOrigin,
			now: new Date(),
			correlationId: locals.correlationId
		}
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
