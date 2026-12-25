/** Why account credit changed (FR-MONET-11). Positive reasons add credit; the rest spend it. */
export type CreditReason =
	'overpayment' | 'unapplied_payment' | 'applied_to_invoice' | 'refunded_to_credit' | 'paid_out';

const INCOMING_REASONS: ReadonlySet<CreditReason> = new Set([
	'overpayment',
	'unapplied_payment',
	'refunded_to_credit'
]);

export function isIncomingCredit(reason: CreditReason): boolean {
	return INCOMING_REASONS.has(reason);
}
