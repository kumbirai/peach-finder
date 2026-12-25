import { beforeEach, describe, expect, it, vi } from 'vitest';

const safeFetch = vi.fn();
vi.mock('../../../shared/http', () => ({ safeFetch }));

const { PaystackGateway, toPspStatus } = await import('./paystack-gateway');

function respond(status: number, body: unknown): void {
	safeFetch.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
}

function sentBody(): Record<string, unknown> {
	const call = safeFetch.mock.calls[0];
	if (!call) throw new Error('No request was sent');
	return JSON.parse(String((call[1] as { body?: string }).body)) as Record<string, unknown>;
}

const charge = {
	authorizationCode: 'AUTH_x',
	email: 'provider@example.com',
	amountCents: 19900,
	reference: 'pf-ref',
	metadata: { providerProfileId: 'p', invoiceId: 'i' }
};

describe('PaystackGateway.chargeAuthorization', () => {
	beforeEach(() => safeFetch.mockReset());

	it('sends ZAR cents unchanged and the customer email', async () => {
		respond(200, {
			status: true,
			data: { status: 'success', amount: 19900, currency: 'ZAR', channel: 'card' }
		});
		const result = await new PaystackGateway('sk_test').chargeAuthorization(charge);
		expect(sentBody()).toMatchObject({
			amount: 19900,
			currency: 'ZAR',
			email: 'provider@example.com',
			reference: 'pf-ref',
			authorization_code: 'AUTH_x'
		});
		expect(result).toEqual({
			ok: true,
			value: {
				reference: 'pf-ref',
				status: 'success',
				amountCents: 19900,
				currency: 'ZAR',
				channel: 'card'
			}
		});
	});

	it('reports a decline Paystack answered synchronously', async () => {
		respond(200, {
			status: true,
			data: { status: 'failed', amount: 19900, currency: 'ZAR', channel: 'card' }
		});
		const result = await new PaystackGateway('sk_test').chargeAuthorization(charge);
		expect(result.ok && result.value.status).toBe('failed');
	});

	it('treats a 400 refusal as a definite decline', async () => {
		respond(400, { status: false, message: 'Invalid authorization' });
		const result = await new PaystackGateway('sk_test').chargeAuthorization(charge);
		expect(result.ok && result.value.status).toBe('failed');
	});

	it.each([401, 429, 500, 503])('treats HTTP %i as an unknown outcome', async (status) => {
		respond(status, { status: false });
		const result = await new PaystackGateway('sk_test').chargeAuthorization(charge);
		expect(result).toEqual({ ok: false, error: { kind: 'unavailable', dependency: 'paystack' } });
	});

	it('treats a network failure as an unknown outcome', async () => {
		safeFetch.mockRejectedValueOnce(new Error('socket hang up'));
		const result = await new PaystackGateway('sk_test').chargeAuthorization(charge);
		expect(result.ok).toBe(false);
	});
});

describe('PaystackGateway hosted payments and verify', () => {
	beforeEach(() => safeFetch.mockReset());

	it('opens a checkout limited to instant EFT and Capitec Pay', async () => {
		respond(200, { status: true, data: { authorization_url: 'https://checkout.paystack.com/x' } });
		const result = await new PaystackGateway('sk_test').initializeHostedPayment({
			email: 'provider@example.com',
			amountCents: 9900,
			reference: 'pf-ref',
			callbackUrl: 'https://peach-finder.com/cb',
			metadata: { providerProfileId: 'p', ownerId: 'o', invoiceId: 'i' }
		});
		expect(result).toEqual({ ok: true, value: { redirectUrl: 'https://checkout.paystack.com/x' } });
		expect(sentBody()).toMatchObject({ amount: 9900, channels: ['eft', 'capitec_pay'] });
	});

	it('reports a transaction Paystack does not know as not_found', async () => {
		respond(400, { status: false, message: 'Transaction reference not found' });
		const result = await new PaystackGateway('sk_test').verifyTransaction('pf-ref');
		expect(result.ok && result.value.status).toBe('not_found');
	});

	it('maps a verified transaction', async () => {
		respond(200, {
			status: true,
			data: {
				status: 'success',
				reference: 'pf-ref',
				amount: 9900,
				currency: 'ZAR',
				channel: 'eft'
			}
		});
		const result = await new PaystackGateway('sk_test').verifyTransaction('pf-ref');
		expect(result).toEqual({
			ok: true,
			value: {
				reference: 'pf-ref',
				status: 'success',
				amountCents: 9900,
				currency: 'ZAR',
				channel: 'eft'
			}
		});
	});
});

describe('PaystackGateway.verifyAuthorization', () => {
	beforeEach(() => safeFetch.mockReset());
	const context = { ownerId: 'owner-1', providerProfileId: 'profile-1' };

	it('returns the customer email and the card brand and last four', async () => {
		respond(200, {
			status: true,
			data: {
				status: 'success',
				amount: 100,
				metadata: context,
				customer: { customer_code: 'CUS_1', email: 'provider@example.com' },
				authorization: {
					authorization_code: 'AUTH_1',
					last4: '4081',
					brand: 'visa',
					reusable: true
				}
			}
		});
		const result = await new PaystackGateway('sk_test').verifyAuthorization('pf_auth_1', context);
		expect(result).toEqual({
			ok: true,
			value: {
				customerCode: 'CUS_1',
				customerEmail: 'provider@example.com',
				authorizationCode: 'AUTH_1',
				cardLast4: '4081',
				cardBrand: 'Visa',
				authorizationAmountCents: 100
			}
		});
	});

	it('refuses a card Paystack says cannot be charged again', async () => {
		respond(200, {
			status: true,
			data: {
				status: 'success',
				metadata: context,
				customer: { customer_code: 'CUS_1', email: 'provider@example.com' },
				authorization: { authorization_code: 'AUTH_1', reusable: false }
			}
		});
		const result = await new PaystackGateway('sk_test').verifyAuthorization('pf_auth_1', context);
		expect(result.ok).toBe(false);
	});

	it('refuses an authorization made for someone else', async () => {
		respond(200, { status: true, data: { status: 'success', metadata: { ownerId: 'other' } } });
		const result = await new PaystackGateway('sk_test').verifyAuthorization('pf_auth_1', context);
		expect(result).toEqual({
			ok: false,
			error: { kind: 'forbidden', reason: 'payment_authorization_owner_mismatch' }
		});
	});
});

describe('toPspStatus', () => {
	it.each([
		['success', 'success'],
		['failed', 'failed'],
		['reversed', 'failed'],
		['abandoned', 'abandoned'],
		['ongoing', 'pending'],
		[undefined, 'pending']
	])('%s → %s', (status, expected) => {
		expect(toPspStatus(status)).toBe(expected);
	});
});

describe('PaystackGateway refunds', () => {
	beforeEach(() => safeFetch.mockReset());
	const refund = {
		transactionReference: 'pf_auth_1',
		refundReference: 'pfr-1',
		amountCents: 100,
		merchantNote: 'Card check refund'
	};

	it('sends the transaction, amount in cents and our refund reference', async () => {
		respond(200, { status: true, data: { status: 'pending', reference: 'pfr-1' } });
		const result = await new PaystackGateway('sk_test').refundTransaction(refund);
		expect(result).toEqual({ ok: true, value: { status: 'pending' } });
		expect(sentBody()).toMatchObject({
			transaction: 'pf_auth_1',
			amount: 100,
			currency: 'ZAR',
			reference: 'pfr-1'
		});
	});

	it('reports a refusal with Paystack’s message and an outage as unknown', async () => {
		respond(400, { status: false, message: 'Transaction has been fully reversed' });
		expect(await new PaystackGateway('sk_test').refundTransaction(refund)).toEqual({
			ok: true,
			value: { status: 'rejected', message: 'Transaction has been fully reversed' }
		});
		respond(502, { status: false });
		expect((await new PaystackGateway('sk_test').refundTransaction(refund)).ok).toBe(false);
	});

	it('finds a refund by our reference, or reports none', async () => {
		respond(200, { status: true, data: [{ status: 'processed', reference: 'pfr-1' }] });
		expect(await new PaystackGateway('sk_test').findRefund('pfr-1')).toEqual({
			ok: true,
			value: { status: 'processed' }
		});
		respond(200, { status: true, data: [] });
		expect(await new PaystackGateway('sk_test').findRefund('pfr-2')).toEqual({
			ok: true,
			value: null
		});
	});
});
