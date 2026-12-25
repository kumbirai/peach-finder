import { Err, Ok, type Result, type UseCaseError } from '../../../shared/result';
import type {
	HostedPaymentRequest,
	PaymentAuthorizationResult,
	PaymentAuthorizationSession,
	PaymentGateway,
	PspRefund,
	PspTransaction
} from '../app/ports';
import { FakeHostedPsp, type FakeHostedOutcome } from './fake-hosted-psp';
import { signFakeWebhookPayload } from './webhook-signature';

type PendingAuthorization = {
	email: string;
	metadata: { providerProfileId: string; ownerId: string };
	completed: boolean;
};

/**
 * How the next saved-card charge behaves. The two timeouts both return `unavailable` (outcome
 * unknown) and differ in what verify later reports — whether the charge actually happened.
 */
export type FakeChargeBehaviour = 'success' | 'failed' | 'timeout_charged' | 'timeout_not_charged';

/** How the next refund request behaves: accepted, refused, or accepted with the answer lost. */
export type FakeRefundBehaviour = 'accepted' | 'rejected' | 'timeout_accepted';

type FakeRefund = {
	transactionReference: string;
	amountCents: number;
	status: Exclude<PspRefund['status'], 'rejected'>;
};

/** Dev/test stand-in for Paystack (never in production — see payment-adapters.ts). */
export class FakePaymentGateway implements PaymentGateway {
	private readonly authorizations = new Map<string, PendingAuthorization>();
	private readonly psp: FakeHostedPsp;
	private nextCharge: FakeChargeBehaviour = 'success';
	private nextRefund: FakeRefundBehaviour = 'accepted';
	private readonly refunds = new Map<string, FakeRefund>();
	private webhookSequence = 0;

	constructor(private readonly appOrigin: string) {
		this.psp = new FakeHostedPsp(
			(reference) =>
				`${appOrigin}/provider/billing/top-up/checkout?psp=paystack&reference=${encodeURIComponent(reference)}`
		);
	}

	async initializeAuthorization(input: {
		email: string;
		callbackUrl: string;
		metadata: { providerProfileId: string; ownerId: string };
	}): Promise<Result<PaymentAuthorizationSession, UseCaseError>> {
		const reference = `fake_auth_${crypto.randomUUID()}`;
		this.authorizations.set(reference, {
			email: input.email,
			metadata: input.metadata,
			completed: false
		});
		const callback = new URL(input.callbackUrl);
		callback.searchParams.set('reference', reference);
		return Ok({
			authorizationUrl: `${this.appOrigin}/provider/billing/payment-method/hosted?reference=${encodeURIComponent(reference)}&callback=${encodeURIComponent(callback.toString())}`,
			reference
		});
	}

	async verifyAuthorization(
		reference: string,
		context: { ownerId: string; providerProfileId: string }
	): Promise<Result<PaymentAuthorizationResult, UseCaseError>> {
		const session = this.authorizations.get(reference);
		if (!session) {
			return Err({ kind: 'not_found', resource: 'payment_authorization' });
		}
		if (
			session.metadata.ownerId !== context.ownerId ||
			session.metadata.providerProfileId !== context.providerProfileId
		) {
			return Err({ kind: 'forbidden', reason: 'payment_authorization_owner_mismatch' });
		}
		if (!session.completed) {
			return Err({
				kind: 'precondition_failed',
				reason: 'Payment authorization was not completed.'
			});
		}
		return Ok({
			customerCode: `CUS_fake_${session.metadata.providerProfileId.slice(0, 8)}`,
			customerEmail: session.email,
			authorizationCode: `AUTH_fake_${reference.slice(-8)}`,
			cardLast4: '4242',
			cardBrand: 'Visa',
			authorizationAmountCents: 100
		});
	}

	async chargeAuthorization(input: {
		authorizationCode: string;
		email: string;
		amountCents: number;
		reference: string;
		metadata: { providerProfileId: string; invoiceId: string };
	}): Promise<Result<PspTransaction, UseCaseError>> {
		const behaviour = this.nextCharge;
		this.nextCharge = 'success';
		const transaction = (status: PspTransaction['status']): PspTransaction => ({
			reference: input.reference,
			status,
			amountCents: input.amountCents,
			currency: 'ZAR',
			channel: 'card'
		});
		switch (behaviour) {
			case 'success':
			case 'failed': {
				const result = transaction(behaviour);
				this.psp.record(result);
				return Ok(result);
			}
			case 'timeout_charged':
				this.psp.record(transaction('success'));
				return Err({ kind: 'unavailable', dependency: 'paystack' });
			case 'timeout_not_charged':
				this.psp.record(transaction('not_found'));
				return Err({ kind: 'unavailable', dependency: 'paystack' });
		}
	}

	async initializeHostedPayment(
		input: HostedPaymentRequest
	): Promise<Result<{ redirectUrl: string }, UseCaseError>> {
		return Ok({
			redirectUrl: this.psp.open({
				reference: input.reference,
				amountCents: input.amountCents,
				channel: 'eft',
				callbackUrl: input.callbackUrl
			})
		});
	}

	async verifyTransaction(reference: string): Promise<Result<PspTransaction, UseCaseError>> {
		return Ok(this.psp.verify(reference));
	}

	async refundTransaction(input: {
		transactionReference: string;
		refundReference: string;
		amountCents: number;
		merchantNote: string;
	}): Promise<Result<PspRefund, UseCaseError>> {
		const behaviour = this.nextRefund;
		this.nextRefund = 'accepted';
		if (behaviour === 'rejected') {
			return Ok({ status: 'rejected', message: 'Transaction has been fully reversed' });
		}
		this.refunds.set(input.refundReference, {
			transactionReference: input.transactionReference,
			amountCents: input.amountCents,
			status: 'pending'
		});
		return behaviour === 'timeout_accepted'
			? Err({ kind: 'unavailable', dependency: 'paystack' })
			: Ok({ status: 'pending' });
	}

	async findRefund(refundReference: string): Promise<Result<PspRefund | null, UseCaseError>> {
		const refund = this.refunds.get(refundReference);
		return Ok(refund ? { status: refund.status } : null);
	}

	/** Dev helper: decide how the next refund request behaves. */
	armNextRefund(behaviour: FakeRefundBehaviour): void {
		this.nextRefund = behaviour;
	}

	/**
	 * Dev helper: the signed `refund.*` webhook Paystack would send when a refund changes state,
	 * for a refund this fake accepted or one made "in the dashboard" (`transactionReference`).
	 */
	buildRefundWebhook(input: {
		transactionReference: string;
		refundReference: string;
		amountCents: number;
		status: 'processed' | 'failed';
	}): { body: string; signature: string } {
		const known = this.refunds.get(input.refundReference);
		if (known) known.status = input.status;
		const body = JSON.stringify({
			event: `refund.${input.status}`,
			data: {
				status: input.status,
				transaction_reference: input.transactionReference,
				refund_reference: input.refundReference,
				amount: String(input.amountCents),
				currency: 'ZAR',
				domain: 'test'
			}
		});
		return { body, signature: signFakeWebhookPayload(body) };
	}

	/** Dev helper: the hosted card page completed the authorization. */
	markCompleted(reference: string): boolean {
		const session = this.authorizations.get(reference);
		if (!session) return false;
		session.completed = true;
		return true;
	}

	/** Dev helper: decide how the next saved-card charge behaves. */
	armNextCharge(behaviour: FakeChargeBehaviour): void {
		this.nextCharge = behaviour;
	}

	/** Dev helper: the fake hosted checkout finished; returns the callback URL to send the payer to. */
	completeHostedPayment(reference: string, outcome: FakeHostedOutcome): string | null {
		return this.psp.complete(reference, outcome)?.callbackUrl ?? null;
	}

	/** Dev helper: the signed webhook Paystack would send for a transaction this fake knows. */
	buildWebhook(reference: string): { body: string; signature: string } | null {
		const transaction = this.psp.get(reference);
		if (!transaction || (transaction.status !== 'success' && transaction.status !== 'failed')) {
			return null;
		}
		const body = JSON.stringify({
			event: transaction.status === 'success' ? 'charge.success' : 'charge.failed',
			data: {
				id: ++this.webhookSequence,
				status: transaction.status,
				reference,
				amount: transaction.amountCents,
				currency: transaction.currency,
				channel: transaction.channel
			}
		});
		return { body, signature: signFakeWebhookPayload(body) };
	}

	reset(): void {
		this.authorizations.clear();
		this.refunds.clear();
		this.psp.reset();
		this.nextCharge = 'success';
		this.nextRefund = 'accepted';
	}
}

let fakeGateway: FakePaymentGateway | null = null;

export function getFakePaymentGateway(appOrigin: string): FakePaymentGateway {
	fakeGateway ??= new FakePaymentGateway(appOrigin);
	return fakeGateway;
}

export function resetFakePaymentGateway(): void {
	fakeGateway?.reset();
}
