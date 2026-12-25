import { describe, expect, it } from 'vitest';
import { CONFIG_DEFAULTS, ConfigRegistry, validateCrossKeys } from './config-registry';

describe('ConfigRegistry', () => {
	it('seeds the LLD defaults', () => {
		expect(CONFIG_DEFAULTS['listing-billing.trial_period_days']).toBe(14);
		expect(CONFIG_DEFAULTS['listing-billing.listing_price_cents']).toBe(9900);
		expect(CONFIG_DEFAULTS['listing-billing.featuring_price_cents']).toBe(4900);
		expect(CONFIG_DEFAULTS['provider-availability.expiry_minutes']).toBe(240);
		expect(CONFIG_DEFAULTS['platform-configuration.operating_timezone']).toBe(
			'Africa/Johannesburg'
		);
	});

	it('rejects reminder lead >= expiry', () => {
		const values = {
			...CONFIG_DEFAULTS,
			'provider-availability.reminder_lead_minutes': 240,
			'provider-availability.expiry_minutes': 240
		};
		expect(validateCrossKeys(values).length).toBeGreaterThan(0);
	});

	it('rejects dunning offsets outside grace', () => {
		const values = {
			...CONFIG_DEFAULTS,
			'listing-billing.grace_period_days': 7,
			'listing-billing.dunning_offset_days': [1, 7]
		};
		expect(
			validateCrossKeys(values).some((i) => i.path === 'listing-billing.dunning_offset_days')
		).toBe(true);
	});

	it('defaults to card and Paystack EFT with the billing holiday off', () => {
		expect(CONFIG_DEFAULTS['listing-billing.enabled_rails']).toEqual(['card', 'paystack_eft']);
		expect(CONFIG_DEFAULTS['listing-billing.lapse_paused']).toBe(false);
		expect(validateCrossKeys(CONFIG_DEFAULTS)).toEqual([]);
	});

	it('keeps at least one way to pay', () => {
		const issues = validateCrossKeys({ ...CONFIG_DEFAULTS, 'listing-billing.enabled_rails': [] });
		expect(issues.some((issue) => issue.path === 'listing-billing.enabled_rails')).toBe(true);
	});

	it('requires every bank detail before bank transfer can be switched on', () => {
		const issues = validateCrossKeys({
			...CONFIG_DEFAULTS,
			'listing-billing.enabled_rails': ['manual_eft'],
			'listing-billing.eft_bank_name': 'Example Bank'
		});
		expect(issues.some((issue) => issue.path === 'listing-billing.eft_account_name')).toBe(true);

		expect(
			validateCrossKeys({
				...CONFIG_DEFAULTS,
				'listing-billing.enabled_rails': ['manual_eft'],
				'listing-billing.eft_bank_name': 'Example Bank',
				'listing-billing.eft_account_name': 'Peach Finder (Pty) Ltd',
				'listing-billing.eft_account_number': '1234567890',
				'listing-billing.eft_branch_code': '250655'
			})
		).toEqual([]);
	});

	it('requires a voucher type before vouchers can be switched on', () => {
		const issues = validateCrossKeys({
			...CONFIG_DEFAULTS,
			'listing-billing.enabled_rails': ['voucher']
		});
		expect(issues.some((issue) => issue.path === 'listing-billing.voucher_issuers')).toBe(true);
	});

	it('validates bank detail digits but allows them empty', () => {
		const accountNumber = ConfigRegistry['listing-billing.eft_account_number'];
		const branchCode = ConfigRegistry['listing-billing.eft_branch_code'];
		expect(accountNumber.safeParse('').success).toBe(true);
		expect(accountNumber.safeParse('12345').success).toBe(false);
		expect(accountNumber.safeParse('62123456789').success).toBe(true);
		expect(branchCode.safeParse('25065').success).toBe(false);
		expect(branchCode.safeParse('250655').success).toBe(true);
	});

	it('keeps the top-up reminder inside the month', () => {
		const issues = validateCrossKeys({
			...CONFIG_DEFAULTS,
			'listing-billing.top_up_reminder_days': 28
		});
		expect(issues.some((issue) => issue.path === 'listing-billing.top_up_reminder_days')).toBe(
			true
		);
	});
});
