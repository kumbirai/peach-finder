import { describe, expect, it } from 'vitest';
import { newId, type InvoiceId } from '../../../shared/ids';
import { invoiceIdFromPspReference, pspReferenceForInvoice } from './psp-settlement';

describe('PSP transaction references', () => {
	it('round-trips the invoice id and is unique per attempt', () => {
		const invoiceId = newId<'InvoiceId'>() as InvoiceId;
		const first = pspReferenceForInvoice(invoiceId);
		const second = pspReferenceForInvoice(invoiceId);
		expect(first).not.toBe(second);
		expect(invoiceIdFromPspReference(first)).toBe(invoiceId);
		expect(invoiceIdFromPspReference(second)).toBe(invoiceId);
	});

	it('ignores references that are not ours (e.g. card authorizations)', () => {
		expect(invoiceIdFromPspReference('pf_auth_0123456789abcdef')).toBeNull();
		expect(invoiceIdFromPspReference('pf-not-a-uuid-abcdefgh')).toBeNull();
	});
});
