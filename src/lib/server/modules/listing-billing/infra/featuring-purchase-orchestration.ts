import type { Database } from '$lib/server/db';
import { publicAppOrigin } from '$lib/server/env';
import type { UserId } from '$lib/server/shared/ids';
import type { Result, UseCaseError } from '$lib/server/shared/result';
import {
	completeFeaturingPurchaseForOwner,
	createPaymentGateway,
	purchaseFeaturingForOwner
} from '../index';
import { dispatchUndispatchedBillingSubscribers } from './dev-dispatch';

export async function executeFeaturingPurchaseForOwner(
	db: Database,
	ownerId: UserId,
	correlationId: string,
	now: Date
): Promise<Result<{ reference: string }, UseCaseError>> {
	const appOrigin = publicAppOrigin();
	const gateway = createPaymentGateway(appOrigin);
	const result = await purchaseFeaturingForOwner(db, ownerId, gateway, correlationId, now);
	if (!result.ok) {
		return result;
	}

	if (!process.env.PAYSTACK_SECRET_KEY?.trim()) {
		const eventId = `evt_featuring_${crypto.randomUUID()}`;
		const complete = await completeFeaturingPurchaseForOwner(
			db,
			ownerId,
			result.value.reference,
			correlationId,
			now,
			eventId
		);
		if (!complete.ok) {
			return complete;
		}
		try {
			await dispatchUndispatchedBillingSubscribers(db);
		} catch {
			// Payment state is committed; subscriber dispatch can be retried by the worker/dev tick.
		}
	}

	return result;
}
