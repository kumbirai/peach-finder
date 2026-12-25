import type { Database } from '../../../db';
import type { ProviderProfileId, UserId } from '../../../shared/ids';
import { getConfig } from '../../platform-configuration';
import { formatBillingDate } from '../../../../format-datetime';
import { formatRand } from '../../../../format-rand';
import {
	buildProviderBillingStatusView,
	type ProviderBillingStatusView
} from '../domain/billing-status';
import { canCancelListingRenewal, type InvoiceLineItem } from '../domain/invoice';
import { buildPaymentMethodSummary } from '../domain/payment-method';
import { canCancelFeaturingRenewal, canPurchaseFeaturing } from '../domain/featuring-state';
import type { EftBankDetails, PaymentOptions } from '../domain/payment-outcomes';
import {
	isPayableState,
	RAIL_LABELS,
	renewalModeFor,
	VOUCHER_ISSUER_LABELS,
	type PaymentRail,
	type RenewalMode,
	type VoucherIssuerId
} from '../domain/payment-rails';
import { addDaysUtc } from '../domain/subscription-state';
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
	pspCustomerEmail: string | null;
	pspAuthorizationCode: string | null;
	cardLast4: string | null;
	cardBrand: string | null;
};
type FeaturingRecord = { cancelAtPeriodEnd: boolean; currentPeriodEndsAt: string | null };
type OpenInvoiceRecord = {
	id: string;
	lineItem: string;
	amountCents: number;
	amountPaidCents: number;
	paymentReference: string | null;
	attemptStartedAt: Date | null;
	issuedAt: Date;
};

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

export type OpenInvoiceDto = {
	invoiceId: string;
	lineItem: InvoiceLineItem;
	amountDueCents: number;
	amountDueLabel: string;
	partlyPaid: boolean;
	eftReference: string | null;
	payBy: string | null;
	payByLabel: string | null;
};

export type PaymentOptionsDto = {
	renewalMode: RenewalMode;
	creditBalanceCents: number;
	creditBalanceLabel: string;
	rails: Array<{ id: PaymentRail; label: string }>;
	voucherIssuers: Array<{ id: VoucherIssuerId; label: string }>;
	bankDetails: EftBankDetails | null;
	openInvoices: OpenInvoiceDto[];
	canPayListing: boolean;
	canPayFeaturing: boolean;
};

export type SelfServeBillingDto = BillingStatusDto & {
	paymentMethod: ReturnType<typeof buildPaymentMethodSummary>;
	cancelAtPeriodEnd: boolean;
	currentPeriodEndsAt: string | null;
	currentPeriodEndsLabel: string | null;
	canCancelRenewal: boolean;
	featuringPriceCents: number;
	featuring: FeaturingBillingDto;
	payment: PaymentOptionsDto;
};

function toOpenInvoiceDto(invoice: OpenInvoiceRecord): OpenInvoiceDto {
	const due = invoice.amountCents - invoice.amountPaidCents;
	const payBy = invoice.paymentReference
		? addDaysUtc(
				invoice.attemptStartedAt ?? invoice.issuedAt,
				getConfig('listing-billing.eft_reference_validity_days')
			).toISOString()
		: null;
	return {
		invoiceId: invoice.id,
		lineItem: invoice.lineItem as InvoiceLineItem,
		amountDueCents: due,
		amountDueLabel: formatRand(due),
		partlyPaid: invoice.amountPaidCents > 0,
		eftReference: invoice.paymentReference,
		payBy,
		payByLabel: payBy ? formatBillingDate(payBy) : null
	};
}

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
	getCreditBalance: (db: Database, profileId: ProviderProfileId) => Promise<number>;
	listOpenInvoices: (db: Database, profileId: ProviderProfileId) => Promise<OpenInvoiceRecord[]>;
	paymentOptions: () => PaymentOptions;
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
			payment: _payment,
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

		const [subscription, listingRow, activeFeaturing, creditBalanceCents, openInvoices] =
			await Promise.all([
				dependencies.getSubscription(db, profileId),
				dependencies.getListing(db, profileId),
				dependencies.getActiveFeaturing(db, profileId),
				dependencies.getCreditBalance(db, profileId),
				dependencies.listOpenInvoices(db, profileId)
			]);
		if (!subscription || !listingRow) return null;

		const options = dependencies.paymentOptions();
		const cardOnFile = Boolean(
			listingRow.pspCustomerRef && listingRow.pspAuthorizationCode && listingRow.pspCustomerEmail
		);
		const payableRails = options.rails.filter((rail) => rail !== 'card' || cardOnFile);
		const hasWayToPay = payableRails.length > 0;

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
			billingContinuity: subscription.billingContinuity,
			renewalMode: renewalModeFor({ hasCardAuthorization: cardOnFile })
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
				pspCustomerRef: cardOnFile ? listingRow.pspCustomerRef : null,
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
					hasWayToPay
				}),
				canCancelRenewal: canCancelFeaturingRenewal({
					active: activeFeaturing !== null,
					currentPeriodEndsAt: activeFeaturing?.currentPeriodEndsAt ?? null,
					cancelAtPeriodEnd: activeFeaturing?.cancelAtPeriodEnd ?? false
				})
			},
			payment: {
				renewalMode: renewalModeFor({ hasCardAuthorization: cardOnFile }),
				creditBalanceCents,
				creditBalanceLabel: formatRand(creditBalanceCents),
				rails: payableRails.map((id) => ({ id, label: RAIL_LABELS[id] })),
				voucherIssuers: options.voucherIssuers.map((id) => ({
					id,
					label: VOUCHER_ISSUER_LABELS[id]
				})),
				bankDetails: options.bankDetails,
				openInvoices: openInvoices.map(toOpenInvoiceDto),
				canPayListing: hasWayToPay && isPayableState('listing', subscription.state),
				canPayFeaturing:
					hasWayToPay && activeFeaturing !== null && isPayableState('featuring', subscription.state)
			}
		};
	}
	return { getBillingStatusForOwner, getSelfServeBillingForOwner };
}
