import type { Database } from '../../../db';
import type { ProviderProfileId, UserId } from '../../../shared/ids';
import { Err, Ok, type Result, type UseCaseError } from '../../../shared/result';

/** Cancelling featuring renewal (FR-MONET-05): the boost stays until its current month ends. */
export function createFeaturingRenewalUseCases(dependencies: {
	getOwnedProfileId: (db: Database, ownerId: UserId) => Promise<ProviderProfileId | null>;
	getActiveFeaturing: (
		db: Database,
		profileId: ProviderProfileId
	) => Promise<{ currentPeriodEndsAt: string | null; cancelAtPeriodEnd: boolean } | null>;
	cancelFeaturingRenewal: (
		db: Database,
		profileId: ProviderProfileId,
		now: Date
	) => Promise<boolean>;
}) {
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

	return { cancelFeaturingRenewalForOwner };
}
