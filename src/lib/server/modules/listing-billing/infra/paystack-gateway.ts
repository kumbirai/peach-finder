import { safeFetch } from '../../../shared/http';
import { Err, Ok, type Result, type UseCaseError } from '../../../shared/result';
import type {
	HostedPaymentRequest,
	PaymentAuthorizationResult,
	PaymentAuthorizationSession,
	PaymentGateway,
	PspRefund,
	PspTransaction
} from '../app/ports';

const PAYSTACK_HOST = 'api.paystack.co';
const TIMEOUT_MS = 10_000;
/** Paystack's ZA instant-EFT and Capitec Pay checkout channels (rail `paystack_eft`). */
export const PAYSTACK_EFT_CHANNELS = ['eft', 'capitec_pay'] as const;
/** The card authorization charge: R1, the smallest amount Paystack accepts for ZAR. */
const AUTHORIZATION_AMOUNT_CENTS = 100;

const UNAVAILABLE: UseCaseError = { kind: 'unavailable', dependency: 'paystack' };

type PaystackEnvelope<T> = { status?: boolean; message?: string; data?: T };

type PaystackTransactionData = {
	status?: string;
	reference?: string;
	amount?: number;
	currency?: string;
	channel?: string;
	metadata?: { ownerId?: string; providerProfileId?: string } | string | null;
	customer?: { customer_code?: string; email?: string };
	authorization?: {
		authorization_code?: string;
		last4?: string;
		brand?: string;
		card_type?: string;
		reusable?: boolean;
	};
};

type PaystackRefundData = { status?: string; reference?: string };

/** Paystack refund statuses (pending, processing, needs-attention, failed, processed). */
export function toPspRefundStatus(
	status: string | undefined
): Exclude<PspRefund['status'], 'rejected'> {
	switch (status) {
		case 'processed':
			return 'processed';
		case 'failed':
			return 'failed';
		case 'processing':
			return 'processing';
		default:
			return 'pending';
	}
}

/** Paystack transaction statuses → the PSP-neutral status the billing core understands. */
export function toPspStatus(status: string | undefined): PspTransaction['status'] {
	switch (status) {
		case 'success':
			return 'success';
		case 'failed':
		case 'reversed':
			return 'failed';
		case 'abandoned':
			return 'abandoned';
		default:
			return 'pending';
	}
}

function toTransaction(
	reference: string,
	data: PaystackTransactionData | undefined
): PspTransaction {
	return {
		reference: data?.reference ?? reference,
		status: toPspStatus(data?.status),
		amountCents: typeof data?.amount === 'number' ? data.amount : null,
		currency: data?.currency ?? null,
		channel: data?.channel ?? null
	};
}

/**
 * A 4xx other than auth/rate-limit means Paystack considered the request and refused it, so the
 * charge definitely did not happen. Anything else (5xx, network, timeout) leaves the outcome
 * unknown.
 */
function isDefiniteRefusal(status: number): boolean {
	return status >= 400 && status < 500 && ![401, 403, 408, 429].includes(status);
}

function capitalize(value: string): string {
	return value.charAt(0).toUpperCase() + value.slice(1);
}

export class PaystackGateway implements PaymentGateway {
	constructor(private readonly secretKey: string) {}

	private async call<T>(
		path: string,
		init: { method: 'GET' | 'POST'; body?: Record<string, unknown> }
	): Promise<{ httpStatus: number; envelope: PaystackEnvelope<T> } | null> {
		try {
			const response = await safeFetch(`https://${PAYSTACK_HOST}${path}`, {
				method: init.method,
				timeoutMs: TIMEOUT_MS,
				allowedHosts: [PAYSTACK_HOST],
				headers: {
					Authorization: `Bearer ${this.secretKey}`,
					...(init.body ? { 'Content-Type': 'application/json' } : {})
				},
				...(init.body ? { body: JSON.stringify(init.body) } : {})
			});
			const envelope = (await response.json().catch(() => ({}))) as PaystackEnvelope<T>;
			return { httpStatus: response.status, envelope };
		} catch {
			return null;
		}
	}

	private async initialize(body: Record<string, unknown>): Promise<Result<string, UseCaseError>> {
		const result = await this.call<{ authorization_url?: string }>('/transaction/initialize', {
			method: 'POST',
			body
		});
		const url = result?.envelope.data?.authorization_url;
		if (!result || result.httpStatus >= 300 || !result.envelope.status || !url) {
			return Err(UNAVAILABLE);
		}
		return Ok(url);
	}

	async initializeAuthorization(input: {
		email: string;
		callbackUrl: string;
		metadata: { providerProfileId: string; ownerId: string };
	}): Promise<Result<PaymentAuthorizationSession, UseCaseError>> {
		const reference = `pf_auth_${crypto.randomUUID().replace(/-/g, '')}`;
		const url = await this.initialize({
			email: input.email,
			amount: AUTHORIZATION_AMOUNT_CENTS,
			currency: 'ZAR',
			reference,
			callback_url: input.callbackUrl,
			metadata: input.metadata,
			channels: ['card']
		});
		return url.ok ? Ok({ authorizationUrl: url.value, reference }) : url;
	}

	async verifyAuthorization(
		reference: string,
		context: { ownerId: string; providerProfileId: string }
	): Promise<Result<PaymentAuthorizationResult, UseCaseError>> {
		const result = await this.call<PaystackTransactionData>(
			`/transaction/verify/${encodeURIComponent(reference)}`,
			{ method: 'GET' }
		);
		if (!result || result.httpStatus >= 300 || !result.envelope.status) return Err(UNAVAILABLE);
		const data = result.envelope.data;
		const metadata = typeof data?.metadata === 'object' ? data?.metadata : null;
		if (
			metadata?.ownerId !== context.ownerId ||
			metadata?.providerProfileId !== context.providerProfileId
		) {
			return Err({ kind: 'forbidden', reason: 'payment_authorization_owner_mismatch' });
		}
		if (data?.status !== 'success') {
			return Err({
				kind: 'precondition_failed',
				reason: 'Payment authorization was not completed.'
			});
		}
		const authorization = data.authorization;
		const customerCode = data.customer?.customer_code;
		const customerEmail = data.customer?.email;
		if (!authorization?.authorization_code || !customerCode || !customerEmail) {
			return Err(UNAVAILABLE);
		}
		if (authorization.reusable === false) {
			return Err({
				kind: 'precondition_failed',
				reason: 'That card cannot be saved for renewals. Try another card.'
			});
		}
		const brand = authorization.brand ?? authorization.card_type;
		return Ok({
			customerCode,
			customerEmail,
			authorizationCode: authorization.authorization_code,
			authorizationAmountCents:
				typeof data.amount === 'number' ? data.amount : AUTHORIZATION_AMOUNT_CENTS,
			cardLast4: authorization.last4 ?? '••••',
			cardBrand: brand ? capitalize(brand.trim()) : 'Card'
		});
	}

	async chargeAuthorization(input: {
		authorizationCode: string;
		email: string;
		amountCents: number;
		reference: string;
		metadata: { providerProfileId: string; invoiceId: string };
	}): Promise<Result<PspTransaction, UseCaseError>> {
		const result = await this.call<PaystackTransactionData>('/transaction/charge_authorization', {
			method: 'POST',
			body: {
				authorization_code: input.authorizationCode,
				email: input.email,
				amount: input.amountCents,
				currency: 'ZAR',
				reference: input.reference,
				metadata: input.metadata
			}
		});
		if (!result) return Err(UNAVAILABLE);
		if (result.httpStatus < 300 && result.envelope.status) {
			return Ok(toTransaction(input.reference, result.envelope.data));
		}
		if (isDefiniteRefusal(result.httpStatus)) {
			return Ok({
				reference: input.reference,
				status: 'failed',
				amountCents: input.amountCents,
				currency: 'ZAR',
				channel: 'card'
			});
		}
		return Err(UNAVAILABLE);
	}

	async initializeHostedPayment(
		input: HostedPaymentRequest
	): Promise<Result<{ redirectUrl: string }, UseCaseError>> {
		const url = await this.initialize({
			email: input.email,
			amount: input.amountCents,
			currency: 'ZAR',
			reference: input.reference,
			callback_url: input.callbackUrl,
			metadata: input.metadata,
			channels: [...PAYSTACK_EFT_CHANNELS]
		});
		return url.ok ? Ok({ redirectUrl: url.value }) : url;
	}

	async verifyTransaction(reference: string): Promise<Result<PspTransaction, UseCaseError>> {
		const result = await this.call<PaystackTransactionData>(
			`/transaction/verify/${encodeURIComponent(reference)}`,
			{ method: 'GET' }
		);
		if (!result) return Err(UNAVAILABLE);
		if (result.httpStatus < 300 && result.envelope.status) {
			return Ok(toTransaction(reference, result.envelope.data));
		}
		if (result.httpStatus === 404 || /not found/i.test(result.envelope.message ?? '')) {
			return Ok({
				reference,
				status: 'not_found',
				amountCents: null,
				currency: null,
				channel: null
			});
		}
		return Err(UNAVAILABLE);
	}

	async refundTransaction(input: {
		transactionReference: string;
		refundReference: string;
		amountCents: number;
		merchantNote: string;
	}): Promise<Result<PspRefund, UseCaseError>> {
		const result = await this.call<PaystackRefundData>('/refund', {
			method: 'POST',
			body: {
				transaction: input.transactionReference,
				amount: input.amountCents,
				currency: 'ZAR',
				reference: input.refundReference,
				merchant_note: input.merchantNote
			}
		});
		if (!result) return Err(UNAVAILABLE);
		if (result.httpStatus < 300 && result.envelope.status) {
			return Ok({ status: toPspRefundStatus(result.envelope.data?.status) });
		}
		if (isDefiniteRefusal(result.httpStatus)) {
			return Ok({ status: 'rejected', message: result.envelope.message ?? 'Refund refused' });
		}
		return Err(UNAVAILABLE);
	}

	async findRefund(refundReference: string): Promise<Result<PspRefund | null, UseCaseError>> {
		const result = await this.call<PaystackRefundData[]>(
			`/refund?reference=${encodeURIComponent(refundReference)}`,
			{ method: 'GET' }
		);
		if (!result || result.httpStatus >= 300 || !result.envelope.status) return Err(UNAVAILABLE);
		const match = (result.envelope.data ?? []).find(
			(refund) => refund.reference === refundReference
		);
		return Ok(match ? { status: toPspRefundStatus(match.status) } : null);
	}
}
