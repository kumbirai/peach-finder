import { describe, expect, it } from 'vitest';
import { planLapsePauseSync, planRenewal } from './renewal-plan';

const base = {
	endedCover: 'paid_period' as const,
	creditBalanceCents: 0,
	priceCents: 9900,
	renewalMode: 'card' as const,
	cardRailAvailable: true,
	hasPendingCardCharge: false,
	cancelAtPeriodEnd: false
};

describe('planRenewal', () => {
	it('charges the saved card in card mode', () => {
		expect(planRenewal(base)).toEqual({ action: 'charge_card' });
	});

	it('waits for an in-flight card charge instead of charging twice', () => {
		expect(planRenewal({ ...base, hasPendingCardCharge: true })).toEqual({
			action: 'await_pending_charge'
		});
	});

	it('pays from credit first when the balance covers the price', () => {
		expect(planRenewal({ ...base, creditBalanceCents: 9900 })).toEqual({
			action: 'pay_from_credit'
		});
	});

	it('settles a free (zero-price) period without charging', () => {
		expect(planRenewal({ ...base, priceCents: 0 })).toEqual({ action: 'pay_from_credit' });
	});

	it('does not use partial credit to renew', () => {
		expect(planRenewal({ ...base, creditBalanceCents: 9899 })).toEqual({ action: 'charge_card' });
	});

	it('enters grace with "top up" in prepaid mode', () => {
		expect(planRenewal({ ...base, renewalMode: 'prepaid' })).toEqual({
			action: 'lapse',
			graceReason: 'top_up_due'
		});
	});

	it('treats a card-mode listing as prepaid when the card rail is unavailable', () => {
		expect(planRenewal({ ...base, cardRailAvailable: false })).toEqual({
			action: 'lapse',
			graceReason: 'top_up_due'
		});
	});

	it('uses the trial reason when the free period ends without a card', () => {
		expect(planRenewal({ ...base, endedCover: 'trial', renewalMode: 'prepaid' })).toEqual({
			action: 'lapse',
			graceReason: 'trial_ended'
		});
	});

	it('honours a cancelled renewal before spending credit or charging', () => {
		expect(planRenewal({ ...base, cancelAtPeriodEnd: true, creditBalanceCents: 50_000 })).toEqual({
			action: 'lapse',
			graceReason: 'renewal_cancelled'
		});
	});
});

describe('planLapsePauseSync', () => {
	it('opens a pause when the setting turns on', () => {
		expect(planLapsePauseSync({ configPaused: true, hasOpenPause: false })).toBe('open');
	});

	it('closes the pause when the setting turns off', () => {
		expect(planLapsePauseSync({ configPaused: false, hasOpenPause: true })).toBe('close');
	});

	it('does nothing when already in step', () => {
		expect(planLapsePauseSync({ configPaused: true, hasOpenPause: true })).toBe('none');
		expect(planLapsePauseSync({ configPaused: false, hasOpenPause: false })).toBe('none');
	});
});
