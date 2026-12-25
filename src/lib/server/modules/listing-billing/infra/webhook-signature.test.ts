import { describe, expect, it } from 'vitest';
import {
	parseTimestampedSignature,
	parsePaystackWebhookBody,
	paystackSignatureHeader,
	paystackWebhookSigningSecret,
	timestampedSignatureHeader,
	verifyPaystackWebhookSignature,
	verifyTimestampedSignature
} from './webhook-signature';

describe('Paystack webhook parsing', () => {
	it('accepts Paystack’s shape, which has no top-level id', () => {
		const event = parsePaystackWebhookBody(
			JSON.stringify({
				event: 'charge.success',
				data: { id: 302961, reference: 'pf-x', amount: 9900, currency: 'ZAR', channel: 'eft' }
			})
		);
		expect(event).toEqual({
			event: 'charge.success',
			data: { reference: 'pf-x', amount: 9900, currency: 'ZAR', channel: 'eft' }
		});
	});

	it('reads refund events, whose amount is a digit string', () => {
		const event = parsePaystackWebhookBody(
			JSON.stringify({
				event: 'refund.processed',
				data: {
					transaction_reference: 'pf-x',
					refund_reference: null,
					amount: '4900',
					currency: 'ZAR'
				}
			})
		);
		expect(event?.data).toEqual({
			transaction_reference: 'pf-x',
			refund_reference: null,
			amount: 4900,
			currency: 'ZAR'
		});
	});

	it.each([
		'not json',
		'{}',
		'{"event":"charge.success"}',
		'{"event":"x","data":{"amount":1.5}}',
		'{"event":"x","data":{"amount":"12.50"}}'
	])('rejects %s', (body) => {
		expect(parsePaystackWebhookBody(body)).toBeNull();
	});
});

describe('Paystack-Signature verification', () => {
	const rawBody = '{"event":"charge.success","data":{"reference":"pf-x"}}';
	const secret = 'whsec_test_secret';
	const now = new Date('2026-12-23T10:00:00.000Z');
	const header = (input: { at?: Date; body?: string; signingSecret?: string } = {}) =>
		paystackSignatureHeader({
			rawBody: input.body ?? rawBody,
			signingSecret: input.signingSecret ?? secret,
			keyId: 'whk_1',
			now: input.at ?? now
		});

	it('signs t.<raw body> and puts the key id before the signature', () => {
		expect(header()).toMatch(/^t=1798020000,v1=whk_1:[0-9a-f]{128}$/);
	});

	it('accepts a genuine event within five minutes either way', () => {
		for (const offsetSeconds of [-300, 0, 300]) {
			const at = new Date(now.getTime() + offsetSeconds * 1000);
			expect(
				verifyPaystackWebhookSignature({
					rawBody,
					header: header({ at }),
					signingSecret: secret,
					now
				})
			).toBe(true);
		}
	});

	it('rejects replays outside the window, tampered bodies, other secrets and bad headers', () => {
		const stale = header({ at: new Date(now.getTime() - 301_000) });
		expect(
			verifyPaystackWebhookSignature({ rawBody, header: stale, signingSecret: secret, now })
		).toBe(false);
		expect(
			verifyPaystackWebhookSignature({
				rawBody: `${rawBody} `,
				header: header(),
				signingSecret: secret,
				now
			})
		).toBe(false);
		expect(
			verifyPaystackWebhookSignature({
				rawBody,
				header: header({ signingSecret: 'whsec_other' }),
				signingSecret: secret,
				now
			})
		).toBe(false);
		for (const bad of [null, '', 'v1=whk_1:abc', 't=1798020000', 't=x,v1=whk_1:abc']) {
			expect(
				verifyPaystackWebhookSignature({ rawBody, header: bad, signingSecret: secret, now })
			).toBe(false);
		}
	});

	it('accepts either signature during a secret rotation', () => {
		const current = header();
		const old = header({ signingSecret: 'whsec_old' });
		const rotating = `${current},v1=whk_0:${old.split(':').pop()}`;
		expect(
			verifyPaystackWebhookSignature({ rawBody, header: rotating, signingSecret: secret, now })
		).toBe(true);
		expect(
			verifyPaystackWebhookSignature({ rawBody, header: rotating, signingSecret: 'whsec_old', now })
		).toBe(true);
		expect(parseTimestampedSignature(rotating)?.signatures).toHaveLength(2);
	});
});

describe('paystackWebhookSigningSecret', () => {
	it('uses the configured whsec_ secret', () => {
		expect(
			paystackWebhookSigningSecret({ NODE_ENV: 'production', PAYSTACK_WEBHOOK_SECRET: 'whsec_x' })
		).toBe('whsec_x');
	});

	it('rejects everything when a live key has no signing secret', () => {
		expect(
			paystackWebhookSigningSecret({ NODE_ENV: 'development', PAYSTACK_SECRET_KEY: 'sk_test_x' })
		).toBeNull();
	});

	it('never uses the fake secret in production', () => {
		expect(paystackWebhookSigningSecret({ NODE_ENV: 'production' })).toBeNull();
		expect(paystackWebhookSigningSecret({ NODE_ENV: 'test' })).toMatch(/^whsec_/);
	});
});

describe('verifyTimestampedSignature (bank feed, HMAC-SHA256)', () => {
	const now = new Date('2026-12-23T10:00:00.000Z');
	const secret = 'bank-feed-secret-with-at-least-32-chars';

	it('verifies a header without a key id and rejects the wrong algorithm', () => {
		const rawBody = '{"lines":[]}';
		const header = timestampedSignatureHeader({ algorithm: 'sha256', rawBody, secret, now });
		expect(header).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);
		expect(verifyTimestampedSignature({ algorithm: 'sha256', rawBody, header, secret, now })).toBe(
			true
		);
		expect(verifyTimestampedSignature({ algorithm: 'sha512', rawBody, header, secret, now })).toBe(
			false
		);
	});
});
