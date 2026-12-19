import type { Database, Transaction } from '../../db';
import type { UserId } from '../../shared/ids';
import { getOwnedProfileIdDb } from '../provider-profile';
import { createBillingHistoryQueries } from './app/get-billing-history';
import {
	findPaidInvoice as findPaidInvoiceForProfile,
	listInvoicesForProfile
} from './infra/invoice-read';
import { getSubscription } from './infra/subscription-read';
import { cancelListingForProfile } from './infra/cancel-on-delete';
import { ensureBuildingListing } from './infra/ensure-building-listing';
import { startTrialOnPublish } from './infra/start-trial-on-publish';
import { handlePhoneVerifiedForTrialEligibility } from './infra/trial-eligibility-handler';
import { runBillingLifecycleTick } from './infra/daily-lifecycle-job';
import { createInitiateListingPaymentForOwner } from './app/initiate-listing-payment';
import { getListingBillingRow } from './infra/listing-billing-write';
import { createBillingStatusQueries } from './app/get-billing-status-for-owner';
import { getActiveFeaturing } from './infra/featuring-read';
import { getConfig } from '../platform-configuration';
import { createFeaturingUseCases } from './app/purchase-featuring';
import { processFeaturingPaymentWebhook } from './infra/featuring-webhook';
import { cancelFeaturingRenewal } from './infra/featuring-read';
import { createSelfServeBillingUseCases } from './app/self-serve-billing';
import { getAccountSummary } from '../identity-and-access/infra/account-lookup';
import { savePaymentMethod, cancelListingRenewal } from './infra/listing-billing-write';

export {
	startTrialOnPublish,
	ensureBuildingListing,
	handlePhoneVerifiedForTrialEligibility,
	runBillingLifecycleTick
};
export {
	getSubscription,
	listTrialEndingListings,
	getActiveListingCount,
	listDiscoverableListedProfileIds,
	listingStateLabel,
	type SubscriptionSummary
} from './infra/subscription-read';
export {
	getActiveFeaturing,
	getActiveFeaturingActivatedAt,
	listFeaturingActivationsInRange,
	type FeaturingActivationEvent
} from './infra/featuring-read';
export {
	type BillingStatusDto,
	type SelfServeBillingDto
} from './app/get-billing-status-for-owner';
const billingStatusQueries = createBillingStatusQueries({
	getOwnedProfileId: getOwnedProfileIdDb,
	getSubscription,
	getListing: getListingBillingRow,
	getActiveFeaturing,
	getConfig
});
export const { getBillingStatusForOwner, getSelfServeBillingForOwner } = billingStatusQueries;
export {
	buildProviderBillingStatusView,
	formatListingPrice,
	type ProviderBillingStatusView
} from './domain/billing-status';
export {
	resolveTrialStartPlan,
	inferResumedListingState,
	isResumablePriorListing,
	type BillingContinuity,
	type TrialStartPlan
} from './domain/trial-eligibility';
export { isDiscoverableListingState } from './domain/listing-visibility';
export { trialEndingDashboardNotification } from './domain/trial-ending-dashboard';
export type { BillingPriceDto, InitializePaymentMethodResult } from './app/self-serve-billing';
const selfServeBilling = createSelfServeBillingUseCases({
	getOwnedProfileId: getOwnedProfileIdDb,
	getAccountSummary,
	getListing: getListingBillingRow,
	savePaymentMethod,
	cancelListingRenewal
});
export const {
	initializePaymentMethodForOwner,
	completePaymentMethodForOwner,
	getBillingPriceForOwner,
	cancelListingRenewalForOwner
} = selfServeBilling;
export const { getBillingHistoryForOwner, getPaidReceiptForOwner } = createBillingHistoryQueries({
	getOwnedProfileId: getOwnedProfileIdDb,
	listInvoices: listInvoicesForProfile,
	findPaidInvoice: findPaidInvoiceForProfile
});
export const initiateListingPaymentForOwner = createInitiateListingPaymentForOwner({
	getListingBillingRow
});
const featuringUseCases = createFeaturingUseCases({
	getOwnedProfileId: getOwnedProfileIdDb,
	getListing: getListingBillingRow,
	getActiveFeaturing,
	getConfig,
	processPayment: processFeaturingPaymentWebhook,
	cancelFeaturingRenewal
});
export const {
	purchaseFeaturingForOwner,
	completeFeaturingPurchaseForOwner,
	cancelFeaturingRenewalForOwner
} = featuringUseCases;
export { createPaymentGateway, getFakePaymentGateway } from './infra/payment-gateway-factory';

export async function cancelListingForOwner(
	tx: Transaction,
	ownerId: UserId,
	now: Date
): Promise<void> {
	const profileId = await getOwnedProfileIdDb(tx as Database, ownerId);
	if (!profileId) return;
	await cancelListingForProfile(tx, profileId, now);
}

export async function exportFor(userId: UserId): Promise<{
	listing?: {
		state: string;
		listingLabel: string;
		trialEndsAt: string | null;
		graceEndsAt: string | null;
		cancelAtPeriodEnd: boolean;
	};
}> {
	const { getDb } = await import('../../db');
	const profileId = await getOwnedProfileIdDb(getDb(), userId);
	if (!profileId) return {};
	const subscription = await getSubscription(getDb(), profileId);
	if (!subscription) return {};
	return {
		listing: {
			state: subscription.state,
			listingLabel: subscription.listingLabel,
			trialEndsAt: subscription.trialEndsAt,
			graceEndsAt: subscription.graceEndsAt,
			cancelAtPeriodEnd: subscription.cancelAtPeriodEnd
		}
	};
}
