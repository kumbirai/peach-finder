import type { Database } from '../../../db';
import type { ProviderProfileId, UserId } from '../../../shared/ids';
import { Err, type Result, type UseCaseError } from '../../../shared/result';
import type { InvoiceLineItem } from '../domain/invoice';
import type { PaymentProgress, TopUpStep } from '../domain/payment-outcomes';
import type { PaymentRail, VoucherIssuerId } from '../domain/payment-rails';
import type { PaymentAdapters } from './ports';

type Context = { now: Date; correlationId: string };
type PspSource = 'paystack' | 'open_banking';

export type OwnerPaymentDependencies = {
	getOwnedProfileId(db: Database, ownerId: UserId): Promise<ProviderProfileId | null>;
	getAccountEmail(db: Database, ownerId: UserId): Promise<string | null>;
	hasActiveFeaturing(db: Database, profileId: ProviderProfileId): Promise<boolean>;
	startTopUp(
		db: Database,
		adapters: PaymentAdapters,
		input: {
			providerProfileId: ProviderProfileId;
			ownerId: UserId;
			email: string;
			lineItem: InvoiceLineItem;
			rail: PaymentRail;
			appOrigin: string;
		} & Context
	): Promise<Result<TopUpStep, UseCaseError>>;
	completeHostedTopUp(
		db: Database,
		adapters: PaymentAdapters,
		input: { providerProfileId: ProviderProfileId; psp: PspSource; reference: string } & Context
	): Promise<Result<PaymentProgress, UseCaseError>>;
	redeemVoucher(
		db: Database,
		adapters: PaymentAdapters,
		input: {
			providerProfileId: ProviderProfileId;
			ownerId: UserId;
			invoiceId: string;
			issuer: VoucherIssuerId;
			pin: string;
			clientIp: string;
		} & Context
	): Promise<Result<PaymentProgress, UseCaseError>>;
};

const NO_LISTING: UseCaseError = { kind: 'not_found', resource: 'listing' };

/** Provider-facing payment use cases (FR-MONET-06, FR-MONET-10): ownership first, then the rail. */
export function createOwnerPaymentUseCases(deps: OwnerPaymentDependencies) {
	async function startTopUpForOwner(
		db: Database,
		adapters: PaymentAdapters,
		ownerId: UserId,
		input: { lineItem: InvoiceLineItem; rail: PaymentRail; appOrigin: string } & Context
	): Promise<Result<TopUpStep, UseCaseError>> {
		const providerProfileId = await deps.getOwnedProfileId(db, ownerId);
		if (!providerProfileId) return Err(NO_LISTING);
		const email = await deps.getAccountEmail(db, ownerId);
		if (!email) {
			return Err({
				kind: 'precondition_failed',
				reason: 'Add a verified email before paying, so we can send your receipt.'
			});
		}
		return deps.startTopUp(db, adapters, { ...input, providerProfileId, ownerId, email });
	}

	/** "Add featuring": a first featuring month. Paying for the next month uses startTopUpForOwner. */
	async function purchaseFeaturingForOwner(
		db: Database,
		adapters: PaymentAdapters,
		ownerId: UserId,
		input: { rail: PaymentRail; appOrigin: string } & Context
	): Promise<Result<TopUpStep, UseCaseError>> {
		const providerProfileId = await deps.getOwnedProfileId(db, ownerId);
		if (!providerProfileId) return Err(NO_LISTING);
		if (await deps.hasActiveFeaturing(db, providerProfileId)) {
			return Err({ kind: 'conflict', reason: 'Featuring is already active on your listing.' });
		}
		return startTopUpForOwner(db, adapters, ownerId, { ...input, lineItem: 'featuring' });
	}

	async function completeHostedTopUpForOwner(
		db: Database,
		adapters: PaymentAdapters,
		ownerId: UserId,
		input: { psp: PspSource; reference: string } & Context
	): Promise<Result<PaymentProgress, UseCaseError>> {
		const providerProfileId = await deps.getOwnedProfileId(db, ownerId);
		if (!providerProfileId) return Err(NO_LISTING);
		return deps.completeHostedTopUp(db, adapters, { ...input, providerProfileId });
	}

	async function redeemVoucherForOwner(
		db: Database,
		adapters: PaymentAdapters,
		ownerId: UserId,
		input: { invoiceId: string; issuer: VoucherIssuerId; pin: string; clientIp: string } & Context
	): Promise<Result<PaymentProgress, UseCaseError>> {
		const providerProfileId = await deps.getOwnedProfileId(db, ownerId);
		if (!providerProfileId) return Err(NO_LISTING);
		return deps.redeemVoucher(db, adapters, { ...input, providerProfileId, ownerId });
	}

	return {
		startTopUpForOwner,
		purchaseFeaturingForOwner,
		completeHostedTopUpForOwner,
		redeemVoucherForOwner
	};
}

export type OwnerPaymentUseCases = ReturnType<typeof createOwnerPaymentUseCases>;
