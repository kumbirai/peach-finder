import type { PspTransaction } from '../app/ports';

export type FakeHostedOutcome = 'success' | 'failed' | 'abandoned';

type FakeTransaction = PspTransaction & { callbackUrl: string | null };

/**
 * In-memory PSP used by the dev/test fakes (never in production — see payment-adapters.ts). It
 * holds the transactions a fake checkout or charge created in *this* process. A reference it never
 * saw reports `pending`, not `not_found`: the worker runs in another process and must not mistake
 * a checkout started by the web process for one the PSP never received.
 */
export class FakeHostedPsp {
	private readonly transactions = new Map<string, FakeTransaction>();

	constructor(private readonly checkoutPath: (reference: string) => string) {}

	open(input: {
		reference: string;
		amountCents: number;
		channel: string;
		callbackUrl: string;
	}): string {
		this.transactions.set(input.reference, {
			reference: input.reference,
			status: 'pending',
			amountCents: input.amountCents,
			currency: 'ZAR',
			channel: input.channel,
			callbackUrl: input.callbackUrl
		});
		return this.checkoutPath(input.reference);
	}

	record(transaction: PspTransaction): void {
		this.transactions.set(transaction.reference, { ...transaction, callbackUrl: null });
	}

	complete(reference: string, outcome: FakeHostedOutcome): FakeTransaction | null {
		const transaction = this.transactions.get(reference);
		if (!transaction || transaction.status !== 'pending') return null;
		transaction.status = outcome;
		return transaction;
	}

	get(reference: string): FakeTransaction | null {
		return this.transactions.get(reference) ?? null;
	}

	verify(reference: string): PspTransaction {
		const transaction = this.transactions.get(reference);
		if (!transaction) {
			return { reference, status: 'pending', amountCents: null, currency: null, channel: null };
		}
		const { callbackUrl: _callbackUrl, ...rest } = transaction;
		return rest;
	}

	reset(): void {
		this.transactions.clear();
	}
}
