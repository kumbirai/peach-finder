import type { PaymentAdapters, PaymentGateway, VoucherIssuer } from '../app/ports';
import { VOUCHER_ISSUERS, type VoucherIssuerId } from '../domain/payment-rails';
import { fakePaymentsAllowed } from './fake-mode';
import { getFakeOpenBankingProvider } from './fake-open-banking';
import { getFakePaymentGateway } from './fake-payment-gateway';
import { getFakeVoucherIssuer } from './fake-voucher-issuers';
import { PaystackGateway } from './paystack-gateway';

/**
 * The card PSP for this deployment: Paystack when `PAYSTACK_SECRET_KEY` is set, the fake in
 * development and tests, and none in a production build without a key (card and Paystack EFT are
 * then simply not offered — a fake never takes the place of a real PSP).
 */
export function createPaymentGateway(appOrigin: string): PaymentGateway | null {
	const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
	if (secretKey) return new PaystackGateway(secretKey);
	return fakePaymentsAllowed() ? getFakePaymentGateway(appOrigin) : null;
}

/**
 * Every rail adapter. The open-banking vendor and the voucher issuers have no production adapter
 * yet (billing LLD §12 Q5–Q6: vendor choice and merchant agreements pending), so outside
 * development and tests those rails report "not operational" and are never offered, whatever the
 * platform configuration says.
 */
export function createPaymentAdapters(appOrigin: string): PaymentAdapters {
	const fakes = fakePaymentsAllowed();
	const voucherIssuers = new Map<VoucherIssuerId, VoucherIssuer>(
		fakes ? VOUCHER_ISSUERS.map((issuer) => [issuer, getFakeVoucherIssuer(issuer)]) : []
	);
	return {
		paystack: createPaymentGateway(appOrigin),
		openBanking: fakes ? getFakeOpenBankingProvider(appOrigin) : null,
		voucherIssuers
	};
}
