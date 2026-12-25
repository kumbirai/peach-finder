import { describe, expect, it } from 'vitest';
import { ConfigRegistry } from '../../platform-configuration/domain/config-registry';
import {
	isPayableState,
	offeredRails,
	offeredVoucherIssuers,
	PAYMENT_RAILS,
	renewalModeFor,
	settlementSourceForRail,
	VOUCHER_ISSUERS
} from './payment-rails';

describe('payment rails', () => {
	it('offers a rail only when it is enabled and operational, in a stable order', () => {
		expect(
			offeredRails({
				enabled: ['manual_eft', 'card', 'voucher'],
				operational: new Set(['card', 'manual_eft', 'paystack_eft'])
			})
		).toEqual(['card', 'manual_eft']);
	});

	it('offers voucher issuers the same way', () => {
		expect(
			offeredVoucherIssuers({ enabled: ['ott', '1voucher'], operational: new Set(['ott']) })
		).toEqual(['ott']);
	});

	it('derives renewal mode from a saved card', () => {
		expect(renewalModeFor({ hasCardAuthorization: true })).toBe('card');
		expect(renewalModeFor({ hasCardAuthorization: false })).toBe('prepaid');
	});

	it('keys Paystack card and EFT payments in one idempotency namespace', () => {
		expect(settlementSourceForRail('card')).toBe('paystack');
		expect(settlementSourceForRail('paystack_eft')).toBe('paystack');
		expect(settlementSourceForRail('manual_eft')).toBe('manual_eft');
		expect(settlementSourceForRail('credit')).toBe('credit');
	});

	it('accepts a listing payment in any live or lapsed state, featuring only while live', () => {
		for (const state of ['free_listed', 'paid_listed', 'grace', 'unpublished']) {
			expect(isPayableState('listing', state)).toBe(true);
		}
		expect(isPayableState('listing', 'building')).toBe(false);
		expect(isPayableState('featuring', 'paid_listed')).toBe(true);
		expect(isPayableState('featuring', 'grace')).toBe(false);
	});

	it('matches the rail and issuer lists platform configuration validates', () => {
		const rails = ConfigRegistry['listing-billing.enabled_rails'];
		const issuers = ConfigRegistry['listing-billing.voucher_issuers'];
		expect(rails.safeParse([...PAYMENT_RAILS]).success).toBe(true);
		expect(rails.safeParse(['bitcoin']).success).toBe(false);
		expect(issuers.safeParse([...VOUCHER_ISSUERS]).success).toBe(true);
		expect(rails.safeParse(['card', 'card']).success).toBe(false);
	});
});
