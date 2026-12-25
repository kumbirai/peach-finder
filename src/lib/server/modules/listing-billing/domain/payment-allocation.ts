import { addMonthsUtc } from './subscription-state';

/** How one incoming amount is split against an invoice (FR-MONET-11). Integer cents only. */
export type PaymentAllocation = {
	/** Cents that count towards the invoice. */
	appliedCents: number;
	/** Cents above what was due — becomes account credit. */
	overflowCents: number;
	/** Cents still owed after this payment. */
	remainingDueCents: number;
	settlesInvoice: boolean;
};

export function allocatePayment(input: {
	invoiceAmountCents: number;
	alreadyPaidCents: number;
	incomingCents: number;
}): PaymentAllocation {
	for (const [name, value] of Object.entries(input)) {
		if (!Number.isInteger(value) || value < 0) {
			throw new Error(`${name} must be a non-negative integer number of cents`);
		}
	}
	const due = Math.max(0, input.invoiceAmountCents - input.alreadyPaidCents);
	const appliedCents = Math.min(input.incomingCents, due);
	const remainingDueCents = due - appliedCents;
	return {
		appliedCents,
		overflowCents: input.incomingCents - appliedCents,
		remainingDueCents,
		settlesInvoice: remainingDueCents === 0
	};
}

/**
 * The end of the period a one-month payment buys. Paying early never loses days: the month starts
 * at the later of now and the end of what is already covered (trial end, or current paid period).
 */
export function periodEndAfterPayment(input: { now: Date; coveredUntil: Date | null }): Date {
	const start =
		input.coveredUntil && input.coveredUntil.getTime() > input.now.getTime()
			? input.coveredUntil
			: input.now;
	return addMonthsUtc(start, 1);
}
