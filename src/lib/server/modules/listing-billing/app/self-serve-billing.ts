import type { Database } from '../../../db';
import type { UserId } from '../../../shared/ids';
import { Err, Ok, type Result, type UseCaseError } from '../../../shared/result';
import { getConfig } from '../../platform-configuration';
import { assertNoCardDataInBody } from '../domain/payment-method';
import type { PaymentGateway } from './ports';
import type { ProviderProfileId } from '../../../shared/ids';
import { formatRand } from '../../../../format-rand';

export type InitializePaymentMethodResult = {
	authorizationUrl: string;
	reference: string;
};

export type BillingPriceDto = {
	listing: { amountCents: number; currency: 'ZAR'; amountLabel: string };
	featuring: { amountCents: number; currency: 'ZAR'; amountLabel: string };
};

/** No card PSP is configured in this deployment (billing LLD §13.1). */
const CARD_RAIL_UNAVAILABLE: UseCaseError = {
	kind: 'precondition_failed',
	reason: 'RAIL_DISABLED'
};

export function createSelfServeBillingUseCases(dependencies: {
	getOwnedProfileId: (db: Database, ownerId: UserId) => Promise<ProviderProfileId | null>;
	getAccountSummary: (db: Database, ownerId: UserId) => Promise<{ email: string | null } | null>;
	getListing: (
		db: Database,
		profileId: ProviderProfileId
	) => Promise<{
		state: string;
		currentPeriodEndsAt: Date | null;
		cancelAtPeriodEnd: boolean;
		pspCustomerRef: string | null;
		pspAuthorizationCode: string | null;
	} | null>;
	savePaymentMethod: (
		db: Database,
		profileId: ProviderProfileId,
		input: {
			pspCustomerRef: string;
			pspCustomerEmail: string;
			pspAuthorizationCode: string;
			cardLast4: string;
			cardBrand: string;
			now: Date;
		}
	) => Promise<void>;
	removePaymentMethod: (db: Database, profileId: ProviderProfileId, now: Date) => Promise<boolean>;
	/** Queues the refund of the small charge Paystack made to save the card (LLD §13.8). */
	queueAuthorizationRefund: (
		db: Database,
		input: {
			providerProfileId: ProviderProfileId;
			transactionReference: string;
			amountCents: number;
			now: Date;
		}
	) => Promise<void>;
	cancelListingRenewal: (db: Database, profileId: ProviderProfileId, now: Date) => Promise<boolean>;
}) {
	async function initializePaymentMethodForOwner(
		db: Database,
		ownerId: UserId,
		gateway: PaymentGateway | null,
		input: {
			callbackUrl: string;
			body: Record<string, unknown>;
		}
	): Promise<Result<InitializePaymentMethodResult, UseCaseError>> {
		const cardError = assertNoCardDataInBody(input.body);
		if (cardError) {
			return Err({
				kind: 'validation_failed',
				issues: [{ path: 'paymentMethod', message: cardError }]
			});
		}

		const profileId = await dependencies.getOwnedProfileId(db, ownerId);
		if (!profileId) {
			return Err({ kind: 'not_found', resource: 'listing' });
		}

		const account = await dependencies.getAccountSummary(db, ownerId);
		if (!account?.email) {
			return Err({
				kind: 'precondition_failed',
				reason: 'Add a verified email before saving a payment method.'
			});
		}

		if (!gateway) return Err(CARD_RAIL_UNAVAILABLE);
		const session = await gateway.initializeAuthorization({
			email: account.email,
			callbackUrl: input.callbackUrl,
			metadata: { providerProfileId: profileId, ownerId }
		});

		if (!session.ok) return session;

		return Ok(session.value);
	}

	async function completePaymentMethodForOwner(
		db: Database,
		ownerId: UserId,
		gateway: PaymentGateway | null,
		reference: string,
		now: Date
	): Promise<Result<{ cardLast4: string; cardBrand: string }, UseCaseError>> {
		const profileId = await dependencies.getOwnedProfileId(db, ownerId);
		if (!profileId) {
			return Err({ kind: 'not_found', resource: 'listing' });
		}

		if (!gateway) return Err(CARD_RAIL_UNAVAILABLE);
		const verified = await gateway.verifyAuthorization(reference, {
			ownerId,
			providerProfileId: profileId
		});
		if (!verified.ok) return verified;

		await dependencies.savePaymentMethod(db, profileId, {
			pspCustomerRef: verified.value.customerCode,
			pspCustomerEmail: verified.value.customerEmail,
			pspAuthorizationCode: verified.value.authorizationCode,
			cardLast4: verified.value.cardLast4,
			cardBrand: verified.value.cardBrand,
			now
		});
		await dependencies.queueAuthorizationRefund(db, {
			providerProfileId: profileId,
			transactionReference: reference,
			amountCents: verified.value.authorizationAmountCents,
			now
		});

		return Ok({
			cardLast4: verified.value.cardLast4,
			cardBrand: verified.value.cardBrand
		});
	}

	/**
	 * Removes the saved card. Renewals become prepaid top-ups (FR-MONET-10); the listing stays live
	 * until the end of what is already paid.
	 */
	async function removePaymentMethodForOwner(
		db: Database,
		ownerId: UserId,
		now: Date
	): Promise<Result<{ removed: true }, UseCaseError>> {
		const profileId = await dependencies.getOwnedProfileId(db, ownerId);
		if (!profileId) {
			return Err({ kind: 'not_found', resource: 'listing' });
		}
		const row = await dependencies.getListing(db, profileId);
		if (!row?.pspAuthorizationCode) {
			return Err({ kind: 'precondition_failed', reason: 'There is no saved card to remove.' });
		}
		await dependencies.removePaymentMethod(db, profileId, now);
		return Ok({ removed: true });
	}

	async function getBillingPriceForOwner(
		db: Database,
		ownerId: UserId
	): Promise<Result<BillingPriceDto, UseCaseError>> {
		const profileId = await dependencies.getOwnedProfileId(db, ownerId);
		if (!profileId) {
			return Err({ kind: 'not_found', resource: 'listing' });
		}

		const listingPriceCents = getConfig('listing-billing.listing_price_cents');
		const featuringPriceCents = getConfig('listing-billing.featuring_price_cents');

		return Ok({
			listing: {
				amountCents: listingPriceCents,
				currency: 'ZAR',
				amountLabel: formatRand(listingPriceCents)
			},
			featuring: {
				amountCents: featuringPriceCents,
				currency: 'ZAR',
				amountLabel: formatRand(featuringPriceCents)
			}
		});
	}

	async function cancelListingRenewalForOwner(
		db: Database,
		ownerId: UserId,
		now: Date
	): Promise<Result<{ currentPeriodEndsAt: string }, UseCaseError>> {
		const profileId = await dependencies.getOwnedProfileId(db, ownerId);
		if (!profileId) {
			return Err({ kind: 'not_found', resource: 'listing' });
		}

		const row = await dependencies.getListing(db, profileId);
		if (!row) {
			return Err({ kind: 'not_found', resource: 'listing' });
		}

		if (row.state !== 'paid_listed' || !row.currentPeriodEndsAt) {
			return Err({
				kind: 'precondition_failed',
				reason: 'Cancel renewal is available only while you have an active paid listing period.'
			});
		}

		if (row.cancelAtPeriodEnd) {
			return Err({ kind: 'conflict', reason: 'Renewal is already set to cancel at period end.' });
		}

		await dependencies.cancelListingRenewal(db, profileId, now);

		return Ok({ currentPeriodEndsAt: row.currentPeriodEndsAt.toISOString() });
	}
	return {
		initializePaymentMethodForOwner,
		completePaymentMethodForOwner,
		removePaymentMethodForOwner,
		getBillingPriceForOwner,
		cancelListingRenewalForOwner
	};
}
