import type { Database, Transaction } from '../../db';
import { publicAppOrigin } from '../../env';
import type { ProviderProfileId, UserId } from '../../shared/ids';
import { getOwnedProfileIdDb } from '../provider-profile';
import { getConfig } from '../platform-configuration';
import { getAccountSummary } from '../identity-and-access/infra/account-lookup';
import { createBillingHistoryQueries } from './app/get-billing-history';
import { createBillingStatusQueries } from './app/get-billing-status-for-owner';
import { createFeaturingRenewalUseCases } from './app/featuring-renewal';
import { createOwnerPaymentUseCases } from './app/owner-payments';
import { createSelfServeBillingUseCases } from './app/self-serve-billing';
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
import {
	cancelListingRenewal,
	getListingBillingRow,
	removePaymentMethod,
	savePaymentMethod
} from './infra/listing-billing-write';
import { cancelFeaturingRenewal, getActiveFeaturing } from './infra/featuring-read';
import { getCreditBalance } from './infra/credit-ledger';
import { listOpenInvoices } from './infra/invoice-write';
import { createPaymentAdapters } from './infra/payment-adapters';
import { railAvailability } from './infra/rails-availability';
import { completeHostedTopUp, redeemVoucher, startTopUp } from './infra/top-ups';
import { queueAuthorizationRefund } from './infra/authorization-refunds';

export {
	startTrialOnPublish,
	ensureBuildingListing,
	handlePhoneVerifiedForTrialEligibility,
	runBillingLifecycleTick,
	getCreditBalance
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
	type SelfServeBillingDto,
	type PaymentOptionsDto,
	type OpenInvoiceDto
} from './app/get-billing-status-for-owner';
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
export type { PaymentAdapters } from './app/ports';
export type { PaymentProgress, TopUpStep, EftBankDetails } from './domain/payment-outcomes';
export {
	PAYMENT_RAILS,
	VOUCHER_ISSUERS,
	isPaymentRail,
	isVoucherIssuer,
	type PaymentRail,
	type VoucherIssuerId
} from './domain/payment-rails';
export { createPaymentAdapters, createPaymentGateway } from './infra/payment-adapters';
export { processPaystackWebhook, processOpenBankingWebhook } from './infra/webhook-handler';
export {
	PAYSTACK_SIGNATURE_HEADER,
	verifyTimestampedSignature,
	parsePaystackWebhookBody,
	paystackWebhookSigningSecret,
	verifyPaystackWebhookSignature
} from './infra/webhook-signature';
export { BANK_FEED_SIGNATURE_HEADER, bankFeedSecret } from './infra/bank-feed-auth';
export { paystackWebhookSourceAllowed } from './infra/paystack-webhook-source';
export {
	ingestBankFeed,
	type BankFeedLine,
	type BankFeedResult,
	importStatement,
	addManualStatementLine,
	listStatementLines,
	applyStatementLine,
	dismissStatementLine,
	type ApplyTarget,
	type StatementImportResult,
	type StatementLineState,
	type StatementLineView
} from './infra/eft-reconciliation';
export { recordInvoiceRefund, recordCreditPayout, type RefundMethod } from './infra/refunds';
export { currentLapsePause } from './infra/lapse-pause';

const billingStatusQueries = createBillingStatusQueries({
	getOwnedProfileId: getOwnedProfileIdDb,
	getSubscription,
	getListing: getListingBillingRow,
	getActiveFeaturing,
	getCreditBalance,
	listOpenInvoices,
	paymentOptions: () => railAvailability(createPaymentAdapters(publicAppOrigin())),
	getConfig
});
export const { getBillingStatusForOwner, getSelfServeBillingForOwner } = billingStatusQueries;

const selfServeBilling = createSelfServeBillingUseCases({
	getOwnedProfileId: getOwnedProfileIdDb,
	getAccountSummary,
	getListing: getListingBillingRow,
	savePaymentMethod,
	removePaymentMethod,
	cancelListingRenewal,
	queueAuthorizationRefund
});
export const {
	initializePaymentMethodForOwner,
	completePaymentMethodForOwner,
	removePaymentMethodForOwner,
	getBillingPriceForOwner,
	cancelListingRenewalForOwner
} = selfServeBilling;

export const { getBillingHistoryForOwner, getPaidReceiptForOwner } = createBillingHistoryQueries({
	getOwnedProfileId: getOwnedProfileIdDb,
	listInvoices: listInvoicesForProfile,
	findPaidInvoice: findPaidInvoiceForProfile
});

export const {
	startTopUpForOwner,
	purchaseFeaturingForOwner,
	completeHostedTopUpForOwner,
	redeemVoucherForOwner
} = createOwnerPaymentUseCases({
	getOwnedProfileId: getOwnedProfileIdDb,
	getAccountEmail: async (db, ownerId) => (await getAccountSummary(db, ownerId))?.email ?? null,
	hasActiveFeaturing: async (db, profileId) => (await getActiveFeaturing(db, profileId)) !== null,
	startTopUp,
	completeHostedTopUp,
	redeemVoucher
});

export const { cancelFeaturingRenewalForOwner } = createFeaturingRenewalUseCases({
	getOwnedProfileId: getOwnedProfileIdDb,
	getActiveFeaturing,
	cancelFeaturingRenewal
});

export async function cancelListingForOwner(
	tx: Transaction,
	ownerId: UserId,
	now: Date
): Promise<void> {
	const profileId = await getOwnedProfileIdDb(tx as Database, ownerId);
	if (!profileId) return;
	await cancelListingForProfile(tx, profileId, now);
}

/** Every invoice for the data export (SR-DATA-07), newest first, without PSP references. */
async function listAllInvoices(db: Database, profileId: ProviderProfileId) {
	const all: Awaited<ReturnType<typeof listInvoicesForProfile>>['items'] = [];
	let cursor: string | null = null;
	do {
		const page = await listInvoicesForProfile(db, profileId, { cursor, limit: 50 });
		all.push(...page.items);
		cursor = page.nextCursor;
	} while (cursor);
	return all;
}

export async function exportFor(userId: UserId): Promise<{
	listing?: {
		state: string;
		listingLabel: string;
		trialEndsAt: string | null;
		graceEndsAt: string | null;
		cancelAtPeriodEnd: boolean;
		creditBalanceCents: number;
	};
	invoices?: Array<{
		lineItem: string;
		amountCents: number;
		status: string;
		paymentMethod: string | null;
		issuedAt: string;
		paidAt: string | null;
	}>;
}> {
	const { getDb } = await import('../../db');
	const db = getDb();
	const profileId = await getOwnedProfileIdDb(db, userId);
	if (!profileId) return {};
	const subscription = await getSubscription(db, profileId);
	if (!subscription) return {};
	const [creditBalanceCents, invoices] = await Promise.all([
		getCreditBalance(db, profileId),
		listAllInvoices(db, profileId)
	]);
	return {
		listing: {
			state: subscription.state,
			listingLabel: subscription.listingLabel,
			trialEndsAt: subscription.trialEndsAt,
			graceEndsAt: subscription.graceEndsAt,
			cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
			creditBalanceCents
		},
		invoices: invoices.map((invoice) => ({
			lineItem: invoice.lineItem,
			amountCents: invoice.amountCents,
			status: invoice.status,
			paymentMethod: invoice.rail,
			issuedAt: invoice.issuedAt,
			paidAt: invoice.paidAt
		}))
	};
}
