import { describe, expect, it } from 'vitest';
import { allocatePayment, periodEndAfterPayment } from './payment-allocation';

describe('allocatePayment', () => {
	it('settles an invoice paid in full', () => {
		expect(
			allocatePayment({ invoiceAmountCents: 9900, alreadyPaidCents: 0, incomingCents: 9900 })
		).toEqual({ appliedCents: 9900, overflowCents: 0, remainingDueCents: 0, settlesInvoice: true });
	});

	it('turns an overpayment into overflow', () => {
		expect(
			allocatePayment({ invoiceAmountCents: 9900, alreadyPaidCents: 0, incomingCents: 15000 })
		).toEqual({
			appliedCents: 9900,
			overflowCents: 5100,
			remainingDueCents: 0,
			settlesInvoice: true
		});
	});

	it('keeps an underpaid invoice open for the balance', () => {
		expect(
			allocatePayment({ invoiceAmountCents: 9900, alreadyPaidCents: 0, incomingCents: 4900 })
		).toEqual({
			appliedCents: 4900,
			overflowCents: 0,
			remainingDueCents: 5000,
			settlesInvoice: false
		});
	});

	it('completes a part-paid invoice and overflows the rest', () => {
		expect(
			allocatePayment({ invoiceAmountCents: 9900, alreadyPaidCents: 4900, incomingCents: 6000 })
		).toEqual({
			appliedCents: 5000,
			overflowCents: 1000,
			remainingDueCents: 0,
			settlesInvoice: true
		});
	});

	it('sends everything to overflow when nothing is due', () => {
		expect(
			allocatePayment({ invoiceAmountCents: 9900, alreadyPaidCents: 9900, incomingCents: 100 })
		).toEqual({ appliedCents: 0, overflowCents: 100, remainingDueCents: 0, settlesInvoice: true });
	});

	it('rejects fractional or negative cents', () => {
		expect(() =>
			allocatePayment({ invoiceAmountCents: 99.5, alreadyPaidCents: 0, incomingCents: 1 })
		).toThrow();
		expect(() =>
			allocatePayment({ invoiceAmountCents: 9900, alreadyPaidCents: 0, incomingCents: -1 })
		).toThrow();
	});
});

describe('periodEndAfterPayment', () => {
	const now = new Date('2026-12-10T08:00:00.000Z');

	it('starts the month now when nothing is covered', () => {
		expect(periodEndAfterPayment({ now, coveredUntil: null }).toISOString()).toBe(
			'2027-01-10T08:00:00.000Z'
		);
	});

	it('starts the month now when cover has already ended', () => {
		const ended = new Date('2026-12-01T00:00:00.000Z');
		expect(periodEndAfterPayment({ now, coveredUntil: ended }).toISOString()).toBe(
			'2027-01-10T08:00:00.000Z'
		);
	});

	it('extends from the end of current cover when paying early', () => {
		const coveredUntil = new Date('2026-12-20T00:00:00.000Z');
		expect(periodEndAfterPayment({ now, coveredUntil }).toISOString()).toBe(
			'2027-01-20T00:00:00.000Z'
		);
	});
});
