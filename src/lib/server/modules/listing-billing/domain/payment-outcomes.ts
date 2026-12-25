import type { InvoiceId } from '../../../shared/ids';
import type { PaymentRail, VoucherIssuerId } from './payment-rails';

/** Where a provider's payment stands after one step, in the terms the billing page shows. */
export type PaymentProgress =
	| { outcome: 'paid'; invoiceId: InvoiceId }
	| { outcome: 'partial'; invoiceId: InvoiceId; remainingDueCents: number }
	| { outcome: 'credited'; invoiceId: InvoiceId }
	| { outcome: 'declined'; invoiceId: InvoiceId }
	| { outcome: 'pending'; invoiceId: InvoiceId };

export type EftBankDetails = {
	bankName: string;
	accountName: string;
	accountNumber: string;
	branchCode: string;
	accountType: 'current' | 'savings';
};

/** What the client does next after starting a top-up on a rail (FR-MONET-10). */
export type TopUpStep =
	| { kind: 'settled'; progress: PaymentProgress }
	| { kind: 'redirect'; url: string }
	| {
			kind: 'eft_instructions';
			invoiceId: InvoiceId;
			reference: string;
			amountDueCents: number;
			bankDetails: EftBankDetails;
			payBy: string;
	  }
	| {
			kind: 'voucher_form';
			invoiceId: InvoiceId;
			amountDueCents: number;
			issuers: VoucherIssuerId[];
	  };

/** What a provider can pay on right now (configured on *and* operational in this deployment). */
export type PaymentOptions = {
	rails: PaymentRail[];
	voucherIssuers: VoucherIssuerId[];
	bankDetails: EftBankDetails | null;
};
