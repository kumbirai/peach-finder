import { json, type RequestHandler } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { executeFeaturingPurchaseForOwner } from '$lib/server/modules/listing-billing/infra/featuring-purchase-orchestration';
import { success, useCaseErrorToHttp } from '$lib/server/shared/api';

export const _requiredRole: Role = 'provider';

export const POST: RequestHandler = async ({ locals }) => {
	const db = getDb();
	const now = new Date();
	const result = await executeFeaturingPurchaseForOwner(
		db,
		locals.auth.userId!,
		locals.correlationId,
		now
	);

	if (!result.ok) {
		const http = useCaseErrorToHttp(result.error);
		return json(http.body, { status: http.status });
	}

	return json(success(result.value));
};
