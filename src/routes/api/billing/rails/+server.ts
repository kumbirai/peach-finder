import { json, type RequestHandler } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { getSelfServeBillingForOwner } from '$lib/server/modules/listing-billing';
import { success, useCaseErrorToHttp } from '$lib/server/shared/api';

export const _requiredRole: Role = 'provider';

/** Ways to pay right now, account credit, renewal mode and open invoices (billing LLD §8). */
export const GET: RequestHandler = async ({ locals }) => {
	const billing = await getSelfServeBillingForOwner(getDb(), locals.auth.userId!);
	if (!billing) {
		const http = useCaseErrorToHttp({ kind: 'not_found', resource: 'listing' });
		return json(http.body, { status: http.status });
	}
	return json(success(billing.payment), { headers: { 'cache-control': 'private, no-store' } });
};
