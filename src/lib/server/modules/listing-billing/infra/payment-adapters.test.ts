import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPaymentAdapters, createPaymentGateway } from './payment-adapters';
import { FakePaymentGateway } from './fake-payment-gateway';
import { PaystackGateway } from './paystack-gateway';

const ORIGIN = 'https://peach-finder.com';

describe('payment adapters', () => {
	afterEach(() => vi.unstubAllEnvs());

	it('uses Paystack whenever a secret key is configured', () => {
		vi.stubEnv('NODE_ENV', 'production');
		vi.stubEnv('PAYSTACK_SECRET_KEY', 'sk_live_x');
		expect(createPaymentGateway(ORIGIN)).toBeInstanceOf(PaystackGateway);
	});

	it('never falls back to a fake PSP in production', () => {
		vi.stubEnv('NODE_ENV', 'production');
		vi.stubEnv('PAYSTACK_SECRET_KEY', '');
		const adapters = createPaymentAdapters(ORIGIN);
		expect(adapters.paystack).toBeNull();
		expect(adapters.openBanking).toBeNull();
		expect(adapters.voucherIssuers.size).toBe(0);
	});

	it('offers every fake outside production so all rails can be exercised', () => {
		vi.stubEnv('NODE_ENV', 'test');
		vi.stubEnv('PAYSTACK_SECRET_KEY', '');
		const adapters = createPaymentAdapters(ORIGIN);
		expect(adapters.paystack).toBeInstanceOf(FakePaymentGateway);
		expect(adapters.openBanking).not.toBeNull();
		expect([...adapters.voucherIssuers.keys()]).toEqual(['1voucher', 'ott', 'bluvoucher']);
	});
});
