import { describe, expect, it } from 'vitest';
import { newId, type InvoiceId } from '../../../shared/ids';
import { progressFromRecord, progressFromSettlement } from './payment-progress';

const invoiceId = newId<'InvoiceId'>() as InvoiceId;

describe('payment progress', () => {
	it('reports a duplicate as paid only when the bill really is paid', () => {
		expect(
			progressFromRecord(invoiceId, { status: 'duplicate', invoiceId, invoiceStatus: 'paid' })
		).toEqual({
			outcome: 'paid',
			invoiceId
		});
		expect(
			progressFromRecord(invoiceId, { status: 'duplicate', invoiceId, invoiceStatus: 'pending' })
		).toEqual({ outcome: 'pending', invoiceId });
	});

	it('maps partial and credited outcomes', () => {
		expect(
			progressFromRecord(invoiceId, { status: 'partial', invoiceId, remainingDueCents: 4900 })
		).toEqual({
			outcome: 'partial',
			invoiceId,
			remainingDueCents: 4900
		});
		expect(
			progressFromRecord(invoiceId, { status: 'credited', invoiceId, creditedCents: 9900 })
		).toEqual({
			outcome: 'credited',
			invoiceId
		});
	});

	it('treats a cleared or declined PSP attempt as declined and unknowns as pending', () => {
		expect(progressFromSettlement(invoiceId, { status: 'attempt_cleared' }).outcome).toBe(
			'declined'
		);
		expect(progressFromSettlement(invoiceId, { status: 'still_pending' }).outcome).toBe('pending');
		expect(progressFromSettlement(invoiceId, { status: 'amount_mismatch' }).outcome).toBe(
			'pending'
		);
	});
});
