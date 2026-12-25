import { getConfig } from '../../platform-configuration';
import type { PaymentAdapters } from '../app/ports';
import type { EftBankDetails, PaymentOptions } from '../domain/payment-outcomes';
import { offeredRails, offeredVoucherIssuers, type PaymentRail } from '../domain/payment-rails';

export function eftBankDetails(): EftBankDetails | null {
	const details: EftBankDetails = {
		bankName: getConfig('listing-billing.eft_bank_name'),
		accountName: getConfig('listing-billing.eft_account_name'),
		accountNumber: getConfig('listing-billing.eft_account_number'),
		branchCode: getConfig('listing-billing.eft_branch_code'),
		accountType: getConfig('listing-billing.eft_account_type')
	};
	const complete = [
		details.bankName,
		details.accountName,
		details.accountNumber,
		details.branchCode
	].every((value) => value.trim().length > 0);
	return complete ? details : null;
}

/**
 * What a provider can pay on right now: enabled in platform config (FR-ADM-06) *and* operational in
 * this deployment (adapter present, EFT bank details complete, at least one voucher issuer).
 */
export function railAvailability(adapters: PaymentAdapters): PaymentOptions {
	const voucherIssuers = offeredVoucherIssuers({
		enabled: getConfig('listing-billing.voucher_issuers'),
		operational: new Set(adapters.voucherIssuers.keys())
	});
	const bankDetails = eftBankDetails();
	const operational = new Set<PaymentRail>();
	if (adapters.paystack) {
		operational.add('card');
		operational.add('paystack_eft');
	}
	if (adapters.openBanking) operational.add('open_banking');
	if (voucherIssuers.length > 0) operational.add('voucher');
	if (bankDetails) operational.add('manual_eft');
	const rails = offeredRails({ enabled: getConfig('listing-billing.enabled_rails'), operational });
	return {
		rails,
		voucherIssuers: rails.includes('voucher') ? voucherIssuers : [],
		bankDetails: rails.includes('manual_eft') ? bankDetails : null
	};
}
