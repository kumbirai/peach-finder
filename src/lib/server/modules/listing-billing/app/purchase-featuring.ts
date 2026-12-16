import type { Database } from '../../../db';
import type { UserId } from '../../../shared/ids';
import { Err, Ok, type Result, type UseCaseError } from '../../../shared/result';
import type { PaymentGateway } from './ports';
import { isFeaturableListingState } from '../domain/featuring-state';
import type { ProviderProfileId } from '../../../shared/ids';

export function createFeaturingUseCases(dependencies: {
	getOwnedProfileId: (db: Database, ownerId: UserId) => Promise<ProviderProfileId | null>;
	getListing: (
		db: Database,
		profileId: ProviderProfileId
	) => Promise<{
		state: string;
		pspAuthorizationCode: string | null;
		pspCustomerRef: string | null;
	} | null>;
	getActiveFeaturing: (
		db: Database,
		profileId: ProviderProfileId
	) => Promise<{
		currentPeriodEndsAt: string | null;
		cancelAtPeriodEnd: boolean;
	} | null>;
	getConfig: (key: 'listing-billing.featuring_price_cents') => number;
	processPayment: (
		db: Database,
		input: {
			providerProfileId: ProviderProfileId;
			reference: string;
			eventId: string;
			correlationId: string;
			now: Date;
			kind: 'purchase';
		}
	) => Promise<{ status: 'duplicate' | 'ignored' | 'processed' }>;
	cancelFeaturingRenewal: (
		db: Database,
		profileId: ProviderProfileId,
		now: Date
	) => Promise<boolean>;
}) {
	async function purchaseFeaturingForOwner(
		db: Database,
		ownerId: UserId,
		gateway: PaymentGateway,
		_correlationId: string,
		_now: Date
	): Promise<Result<{ reference: string }, UseCaseError>> {
		const profileId = await dependencies.getOwnedProfileId(db, ownerId);
		if (!profileId) {
			return Err({ kind: 'not_found', resource: 'listing' });
		}

		const row = await dependencies.getListing(db, profileId);
		if (!row) {
			return Err({ kind: 'not_found', resource: 'listing' });
		}

		if (!isFeaturableListingState(row.state)) {
			return Err({
				kind: 'precondition_failed',
				reason: 'Featuring requires an active listing.'
			});
		}

		const activeFeaturing = await dependencies.getActiveFeaturing(db, profileId);
		if (activeFeaturing) {
			return Err({ kind: 'conflict', reason: 'Featuring is already active on your listing.' });
		}

		if (!row.pspAuthorizationCode || !row.pspCustomerRef) {
			return Err({
				kind: 'precondition_failed',
				reason: 'PAYMENT_METHOD_REQUIRED'
			});
		}

		const amountCents = dependencies.getConfig('listing-billing.featuring_price_cents');
		const charge = await gateway.chargeAuthorization({
			authorizationCode: row.pspAuthorizationCode,
			customerCode: row.pspCustomerRef,
			amountCents,
			metadata: { providerProfileId: profileId, lineItem: 'featuring' }
		});

		if (!charge.ok) return charge;

		return Ok({ reference: charge.value.reference });
	}

	async function completeFeaturingPurchaseForOwner(
		db: Database,
		ownerId: UserId,
		reference: string,
		correlationId: string,
		now: Date,
		eventId: string
	): Promise<Result<{ activated: boolean }, UseCaseError>> {
		const profileId = await dependencies.getOwnedProfileId(db, ownerId);
		if (!profileId) {
			return Err({ kind: 'not_found', resource: 'listing' });
		}

		const result = await dependencies.processPayment(db, {
			providerProfileId: profileId,
			reference,
			eventId,
			correlationId,
			now,
			kind: 'purchase'
		});

		if (result.status === 'duplicate') {
			return Ok({ activated: true });
		}
		if (result.status === 'ignored') {
			return Err({
				kind: 'precondition_failed',
				reason: 'Featuring purchase could not be applied.'
			});
		}

		return Ok({ activated: true });
	}

	async function cancelFeaturingRenewalForOwner(
		db: Database,
		ownerId: UserId,
		now: Date
	): Promise<Result<{ currentPeriodEndsAt: string }, UseCaseError>> {
		const profileId = await dependencies.getOwnedProfileId(db, ownerId);
		if (!profileId) {
			return Err({ kind: 'not_found', resource: 'listing' });
		}

		const featuring = await dependencies.getActiveFeaturing(db, profileId);
		if (!featuring?.currentPeriodEndsAt) {
			return Err({
				kind: 'precondition_failed',
				reason: 'Featuring cancel renewal is available only while featuring is active.'
			});
		}

		if (featuring.cancelAtPeriodEnd) {
			return Err({
				kind: 'conflict',
				reason: 'Featuring renewal is already set to cancel at period end.'
			});
		}

		const updated = await dependencies.cancelFeaturingRenewal(db, profileId, now);
		if (!updated) {
			return Err({ kind: 'not_found', resource: 'featuring' });
		}

		return Ok({ currentPeriodEndsAt: featuring.currentPeriodEndsAt });
	}
	return {
		purchaseFeaturingForOwner,
		completeFeaturingPurchaseForOwner,
		cancelFeaturingRenewalForOwner
	};
}
