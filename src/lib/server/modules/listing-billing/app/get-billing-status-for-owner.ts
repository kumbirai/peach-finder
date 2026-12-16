import type { Database } from '../../../db';
import type { ProviderProfileId, UserId } from '../../../shared/ids';
import { getConfig } from '../../platform-configuration';
import { formatBillingDate } from '../../../../format-datetime';
import {
	buildProviderBillingStatusView,
	type ProviderBillingStatusView
} from '../domain/billing-status';
import { canCancelListingRenewal } from '../domain/invoice';
import { buildPaymentMethodSummary } from '../domain/payment-method';
import { canCancelFeaturingRenewal, canPurchaseFeaturing } from '../domain/featuring-state';
import type { BillingContinuity } from '../domain/trial-eligibility';

type SubscriptionRecord = {
	state: string;
	trialStartedAt: string | null;
	trialEndsAt: string | null;
	graceEndsAt: string | null;
	billingContinuity: BillingContinuity;
	currentPeriodEndsAt: string | null;
	cancelAtPeriodEnd: boolean;
	cardLast4: string | null;
	cardBrand: string | null;
};
type ListingRecord = {
	pspCustomerRef: string | null;
	pspAuthorizationCode: string | null;
	cardLast4: string | null;
	cardBrand: string | null;
};
type FeaturingRecord = { cancelAtPeriodEnd: boolean; currentPeriodEndsAt: string | null };

export type BillingStatusDto = {
	state: string;
	trialStartedAt: string | null;
	trialEndsAt: string | null;
	graceEndsAt: string | null;
	billingContinuity: string;
	gracePeriodDays: number;
	listingPriceCents: number;
	dashboard: ProviderBillingStatusView | null;
	featuring: FeaturingBillingDto;
};

export type FeaturingBillingDto = {
	active: boolean;
	cancelAtPeriodEnd: boolean;
	currentPeriodEndsAt: string | null;
	currentPeriodEndsLabel: string | null;
	canPurchase: boolean;
	canCancelRenewal: boolean;
};

export type SelfServeBillingDto = BillingStatusDto & {
	paymentMethod: ReturnType<typeof buildPaymentMethodSummary>;
	cancelAtPeriodEnd: boolean;
	currentPeriodEndsAt: string | null;
	currentPeriodEndsLabel: string | null;
	canCancelRenewal: boolean;
	featuringPriceCents: number;
	featuring: FeaturingBillingDto;
};

export function createBillingStatusQueries(dependencies: {
	getOwnedProfileId: (db: Database, ownerId: UserId) => Promise<ProviderProfileId | null>;
	getSubscription: (
		db: Database,
		profileId: ProviderProfileId
	) => Promise<SubscriptionRecord | null>;
	getListing: (db: Database, profileId: ProviderProfileId) => Promise<ListingRecord | null>;
	getActiveFeaturing: (
		db: Database,
		profileId: ProviderProfileId
	) => Promise<FeaturingRecord | null>;
	getConfig: typeof getConfig;
}) {
	async function getBillingStatusForOwner(
		db: Database,
		ownerId: UserId
	): Promise<BillingStatusDto | null> {
		const selfServe = await getSelfServeBillingForOwner(db, ownerId);
		if (!selfServe) return null;
		const {
			paymentMethod: _pm,
			canCancelRenewal: _cc,
			featuringPriceCents: _fp,
			...status
		} = selfServe;
		return status;
	}

	async function getSelfServeBillingForOwner(
		db: Database,
		ownerId: UserId
	): Promise<SelfServeBillingDto | null> {
		const profileId = await dependencies.getOwnedProfileId(db, ownerId);
		if (!profileId) return null;

		const [subscription, listingRow, activeFeaturing] = await Promise.all([
			dependencies.getSubscription(db, profileId),
			dependencies.getListing(db, profileId),
			dependencies.getActiveFeaturing(db, profileId)
		]);
		if (!subscription || !listingRow) return null;

		const hasRenewalPaymentMethod = Boolean(
			listingRow.pspCustomerRef && listingRow.pspAuthorizationCode
		);

		const gracePeriodDays = dependencies.getConfig('listing-billing.grace_period_days');
		const listingPriceCents = dependencies.getConfig('listing-billing.listing_price_cents');
		const featuringPriceCents = dependencies.getConfig('listing-billing.featuring_price_cents');

		const dashboard = buildProviderBillingStatusView({
			state: subscription.state,
			trialStartedAt: subscription.trialStartedAt,
			trialEndsAt: subscription.trialEndsAt,
			graceEndsAt: subscription.graceEndsAt,
			currentPeriodEndsAt: subscription.currentPeriodEndsAt,
			cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
			gracePeriodDays,
			listingPriceCents,
			billingContinuity: subscription.billingContinuity
		});

		return {
			state: subscription.state,
			trialStartedAt: subscription.trialStartedAt,
			trialEndsAt: subscription.trialEndsAt,
			graceEndsAt: subscription.graceEndsAt,
			billingContinuity: subscription.billingContinuity,
			gracePeriodDays,
			listingPriceCents,
			featuringPriceCents,
			dashboard,
			paymentMethod: buildPaymentMethodSummary({
				pspCustomerRef: hasRenewalPaymentMethod ? listingRow.pspCustomerRef : null,
				cardLast4: subscription.cardLast4,
				cardBrand: subscription.cardBrand
			}),
			cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
			currentPeriodEndsAt: subscription.currentPeriodEndsAt,
			currentPeriodEndsLabel: subscription.currentPeriodEndsAt
				? formatBillingDate(subscription.currentPeriodEndsAt)
				: null,
			canCancelRenewal: canCancelListingRenewal({
				state: subscription.state,
				currentPeriodEndsAt: subscription.currentPeriodEndsAt,
				cancelAtPeriodEnd: subscription.cancelAtPeriodEnd
			}),
			featuring: {
				active: activeFeaturing !== null,
				cancelAtPeriodEnd: activeFeaturing?.cancelAtPeriodEnd ?? false,
				currentPeriodEndsAt: activeFeaturing?.currentPeriodEndsAt ?? null,
				currentPeriodEndsLabel: activeFeaturing?.currentPeriodEndsAt
					? formatBillingDate(activeFeaturing.currentPeriodEndsAt)
					: null,
				canPurchase: canPurchaseFeaturing({
					listingState: subscription.state,
					hasActiveFeaturing: activeFeaturing !== null,
					hasPaymentMethod: hasRenewalPaymentMethod
				}),
				canCancelRenewal: canCancelFeaturingRenewal({
					active: activeFeaturing !== null,
					currentPeriodEndsAt: activeFeaturing?.currentPeriodEndsAt ?? null,
					cancelAtPeriodEnd: activeFeaturing?.cancelAtPeriodEnd ?? false
				})
			}
		};
	}
	return { getBillingStatusForOwner, getSelfServeBillingForOwner };
}
