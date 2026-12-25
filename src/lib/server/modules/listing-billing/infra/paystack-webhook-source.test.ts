import { describe, expect, it } from 'vitest';
import { paystackWebhookSourceAllowed } from './paystack-webhook-source';

describe('paystackWebhookSourceAllowed', () => {
	it('accepts only Paystack addresses in production', () => {
		const env = { NODE_ENV: 'production' };
		expect(paystackWebhookSourceAllowed('52.31.139.75', env)).toBe(true);
		expect(paystackWebhookSourceAllowed('52.214.14.220', env)).toBe(true);
		expect(paystackWebhookSourceAllowed('203.0.113.7', env)).toBe(false);
		expect(paystackWebhookSourceAllowed('', env)).toBe(false);
	});

	it('uses the configured list instead when one is set', () => {
		const env = {
			NODE_ENV: 'production',
			PAYSTACK_WEBHOOK_ALLOWED_IPS: ' 198.51.100.1 , 198.51.100.2 '
		};
		expect(paystackWebhookSourceAllowed('198.51.100.2', env)).toBe(true);
		expect(paystackWebhookSourceAllowed('52.31.139.75', env)).toBe(false);
	});

	it('ignores an empty override and does not filter outside production', () => {
		expect(
			paystackWebhookSourceAllowed('52.49.173.169', {
				NODE_ENV: 'production',
				PAYSTACK_WEBHOOK_ALLOWED_IPS: ' , '
			})
		).toBe(true);
		expect(paystackWebhookSourceAllowed('127.0.0.1', { NODE_ENV: 'development' })).toBe(true);
	});
});
