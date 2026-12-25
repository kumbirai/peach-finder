import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { Ok, type Result, type UseCaseError } from '../../../shared/result';
import type {
	HostedPaymentRequest,
	OpenBankingProvider,
	OpenBankingWebhook,
	PspTransaction
} from '../app/ports';
import { FakeHostedPsp, type FakeHostedOutcome } from './fake-hosted-psp';
import { verifyHmacSignature } from './webhook-signature';

export const FAKE_OPEN_BANKING_SIGNATURE_HEADER = 'x-fake-open-banking-signature';
const FAKE_OPEN_BANKING_SECRET = 'peach-finder-fake-open-banking-webhook-secret';

const WebhookSchema = z.object({
	id: z.string().min(1),
	reference: z.string().min(1),
	status: z.enum(['success', 'failed']),
	amountCents: z.number().int().nonnegative(),
	currency: z.string().min(1)
});

/**
 * Dev/test stand-in for the open-banking PSP (rail `open_banking`). The real vendor — Ozow or
 * Stitch — is not chosen yet (billing LLD §12 Q5); until an adapter for it exists, production does
 * not offer this rail (payment-adapters.ts).
 */
export class FakeOpenBankingProvider implements OpenBankingProvider {
	private readonly psp: FakeHostedPsp;
	private webhookSequence = 0;

	constructor(appOrigin: string) {
		this.psp = new FakeHostedPsp(
			(reference) =>
				`${appOrigin}/provider/billing/top-up/checkout?psp=open_banking&reference=${encodeURIComponent(reference)}`
		);
	}

	async initializeHostedPayment(
		input: HostedPaymentRequest
	): Promise<Result<{ redirectUrl: string }, UseCaseError>> {
		return Ok({
			redirectUrl: this.psp.open({
				reference: input.reference,
				amountCents: input.amountCents,
				channel: 'open_banking',
				callbackUrl: input.callbackUrl
			})
		});
	}

	async verifyTransaction(reference: string): Promise<Result<PspTransaction, UseCaseError>> {
		return Ok(this.psp.verify(reference));
	}

	parseWebhook(rawBody: string, headers: Headers): OpenBankingWebhook | null {
		const signature = headers.get(FAKE_OPEN_BANKING_SIGNATURE_HEADER);
		if (!verifyHmacSignature('sha256', rawBody, signature, FAKE_OPEN_BANKING_SECRET)) return null;
		try {
			const parsed = WebhookSchema.safeParse(JSON.parse(rawBody));
			if (!parsed.success) return null;
			const { id, ...rest } = parsed.data;
			return { eventId: id, ...rest };
		} catch {
			return null;
		}
	}

	/** Dev helper: the fake checkout finished; returns the callback URL to send the payer to. */
	completeHostedPayment(reference: string, outcome: FakeHostedOutcome): string | null {
		return this.psp.complete(reference, outcome)?.callbackUrl ?? null;
	}

	/** Dev helper: the signed webhook the provider would send for a finished transaction. */
	buildWebhook(reference: string): { body: string; signature: string } | null {
		const transaction = this.psp.get(reference);
		if (!transaction || (transaction.status !== 'success' && transaction.status !== 'failed')) {
			return null;
		}
		const body = JSON.stringify({
			id: `ob_evt_${++this.webhookSequence}`,
			reference,
			status: transaction.status,
			amountCents: transaction.amountCents,
			currency: transaction.currency
		});
		return {
			body,
			signature: createHmac('sha256', FAKE_OPEN_BANKING_SECRET).update(body).digest('hex')
		};
	}

	reset(): void {
		this.psp.reset();
	}
}

let fake: FakeOpenBankingProvider | null = null;

export function getFakeOpenBankingProvider(appOrigin: string): FakeOpenBankingProvider {
	fake ??= new FakeOpenBankingProvider(appOrigin);
	return fake;
}
