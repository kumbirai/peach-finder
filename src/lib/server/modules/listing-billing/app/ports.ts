import type { Result, UseCaseError } from '../../../shared/result';
import type { VoucherIssuerId } from '../domain/payment-rails';

export type PaymentAuthorizationSession = {
	authorizationUrl: string;
	reference: string;
};

export type PaymentAuthorizationResult = {
	customerCode: string;
	customerEmail: string;
	authorizationCode: string;
	cardLast4: string;
	cardBrand: string;
	/** What the authorization transaction charged (refunded afterwards, billing LLD §13.8). */
	authorizationAmountCents: number;
};

/** A refund as the PSP reports it. `rejected`: the PSP refused it (e.g. already reversed). */
export type PspRefund =
	| { status: 'pending' | 'processing' | 'processed' | 'failed' }
	| { status: 'rejected'; message: string };

/** A PSP transaction as the PSP reports it. Amounts are ZAR cents (the currency subunit). */
export type PspTransaction = {
	reference: string;
	status: 'success' | 'failed' | 'pending' | 'abandoned' | 'not_found';
	amountCents: number | null;
	currency: string | null;
	/** PSP channel, e.g. Paystack `card`, `eft`, `capitec_pay`. */
	channel: string | null;
};

export type HostedPaymentRequest = {
	email: string;
	amountCents: number;
	reference: string;
	callbackUrl: string;
	metadata: { providerProfileId: string; ownerId: string; invoiceId: string };
};

/** The card PSP (Paystack): saved-card authorizations, charges, and hosted EFT/Capitec Pay. */
export interface PaymentGateway {
	initializeAuthorization(input: {
		email: string;
		callbackUrl: string;
		metadata: { providerProfileId: string; ownerId: string };
	}): Promise<Result<PaymentAuthorizationSession, UseCaseError>>;

	verifyAuthorization(
		reference: string,
		context: { ownerId: string; providerProfileId: string }
	): Promise<Result<PaymentAuthorizationResult, UseCaseError>>;

	/**
	 * Charges a saved authorization. `unavailable` means the outcome is unknown — the charge may or
	 * may not have happened — so callers keep the attempt and resolve it with `verifyTransaction`.
	 */
	chargeAuthorization(input: {
		authorizationCode: string;
		email: string;
		amountCents: number;
		reference: string;
		metadata: { providerProfileId: string; invoiceId: string };
	}): Promise<Result<PspTransaction, UseCaseError>>;

	/** Hosted checkout limited to instant EFT and Capitec Pay (rail `paystack_eft`). */
	initializeHostedPayment(
		input: HostedPaymentRequest
	): Promise<Result<{ redirectUrl: string }, UseCaseError>>;

	verifyTransaction(reference: string): Promise<Result<PspTransaction, UseCaseError>>;

	/**
	 * Refunds `amountCents` of a transaction. `refundReference` is ours and unique, so after a lost
	 * response `findRefund` tells whether the refund already exists.
	 */
	refundTransaction(input: {
		transactionReference: string;
		refundReference: string;
		amountCents: number;
		merchantNote: string;
	}): Promise<Result<PspRefund, UseCaseError>>;

	/** The refund with our reference, or null when the PSP has none. */
	findRefund(refundReference: string): Promise<Result<PspRefund | null, UseCaseError>>;
}

export type OpenBankingWebhook = {
	eventId: string;
	reference: string;
	status: 'success' | 'failed';
	amountCents: number;
	currency: string;
};

/** An independent open-banking PSP (rail `open_banking`; vendor not yet chosen — LLD §12 Q5). */
export interface OpenBankingProvider {
	initializeHostedPayment(
		input: HostedPaymentRequest
	): Promise<Result<{ redirectUrl: string }, UseCaseError>>;

	verifyTransaction(reference: string): Promise<Result<PspTransaction, UseCaseError>>;

	/** Verifies the provider's signature and parses the event; null when either fails. */
	parseWebhook(rawBody: string, headers: Headers): OpenBankingWebhook | null;
}

export type VoucherRedemption =
	{ status: 'redeemed'; issuerTxnRef: string; redeemedCents: number } | { status: 'rejected' };

export type VoucherLookup =
	{ status: 'redeemed'; issuerTxnRef: string; redeemedCents: number } | { status: 'not_redeemed' };

/** One prepaid-voucher issuer (rail `voucher`). */
export interface VoucherIssuer {
	readonly issuer: VoucherIssuerId;
	/** Accepted PIN lengths in digits. */
	readonly pinLengths: readonly number[];
	/**
	 * True when the issuer can redeem part of a voucher's value (the change stays with the
	 * customer). Otherwise the whole value is redeemed and any excess becomes account credit.
	 */
	readonly supportsPartialRedemption: boolean;

	/** `unavailable` means the outcome is unknown; resolve it with `lookup` before any retry. */
	redeem(input: {
		pin: string;
		amountCents: number;
		merchantRef: string;
	}): Promise<Result<VoucherRedemption, UseCaseError>>;

	lookup(merchantRef: string): Promise<Result<VoucherLookup, UseCaseError>>;
}

/** Every adapter this deployment can use. A null/absent adapter means the rail cannot take money. */
export type PaymentAdapters = {
	paystack: PaymentGateway | null;
	openBanking: OpenBankingProvider | null;
	voucherIssuers: ReadonlyMap<VoucherIssuerId, VoucherIssuer>;
};
