import { redirect, type Actions } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import {
	getBillingHistoryForOwner,
	getBillingPriceForOwner,
	getSelfServeBillingForOwner,
	cancelFeaturingRenewalForOwner,
	cancelListingRenewalForOwner
} from '$lib/server/modules/listing-billing';
import { executeFeaturingPurchaseForOwner } from '$lib/server/modules/listing-billing/infra/featuring-purchase-orchestration';
import { failFromUseCase } from '$lib/server/modules/listing-billing/app/use-case-form-failure';

export const _requiredRole: Role = 'provider';

export async function load({ locals, url, setHeaders }) {
	setHeaders({ 'cache-control': 'private, no-store' });
	const db = getDb();
	const ownerId = locals.auth.userId!;
	const notice = url.searchParams.get('notice');
	const cursor = url.searchParams.get('cursor');

	const [billing, priceResult, historyResult] = await Promise.all([
		getSelfServeBillingForOwner(db, ownerId),
		getBillingPriceForOwner(db, ownerId),
		getBillingHistoryForOwner(db, ownerId, { cursor, limit: 20 })
	]);

	return {
		billing,
		price: priceResult.ok ? priceResult.value : null,
		history: historyResult.ok ? historyResult.value.items : [],
		nextCursor: historyResult.ok ? historyResult.value.nextCursor : null,
		olderActivity: Boolean(cursor),
		notice
	};
}

export const actions: Actions = {
	cancelListingRenewal: async ({ locals }) => {
		const db = getDb();
		const result = await cancelListingRenewalForOwner(db, locals.auth.userId!, new Date());
		if (!result.ok) {
			return failFromUseCase(result.error);
		}
		redirect(303, '/provider/billing?notice=cancel_renewal');
	},

	purchaseFeaturing: async ({ locals }) => {
		const db = getDb();
		const now = new Date();
		const result = await executeFeaturingPurchaseForOwner(
			db,
			locals.auth.userId!,
			locals.correlationId,
			now
		);
		if (!result.ok) {
			return failFromUseCase(result.error);
		}
		redirect(303, '/provider/billing?notice=featuring_active');
	},

	cancelFeaturingRenewal: async ({ locals }) => {
		const db = getDb();
		const result = await cancelFeaturingRenewalForOwner(db, locals.auth.userId!, new Date());
		if (!result.ok) {
			return failFromUseCase(result.error);
		}
		redirect(303, '/provider/billing?notice=featuring_renewal_cancelled');
	}
};
