import { z } from 'zod';

const PAYMENT_RAIL_IDS = ['card', 'paystack_eft', 'open_banking', 'voucher', 'manual_eft'] as const;
const VOUCHER_ISSUER_IDS = ['1voucher', 'ott', 'bluvoucher'] as const;

/** Unique values only: a rail or issuer listed twice is a typo, not a preference. */
function uniqueList<T extends string>(values: readonly [T, ...T[]]) {
	return z
		.array(z.enum(values))
		.refine((list) => new Set(list).size === list.length, 'List each option once.');
}

const optionalDigits = (min: number, max: number, label: string) =>
	z
		.string()
		.refine(
			(value) => value === '' || new RegExp(`^\\d{${min},${max}}$`).test(value),
			`${label} must be ${min === max ? min : `${min}–${max}`} digits.`
		);

const ianaTz = z.string().refine((value) => {
	try {
		Intl.DateTimeFormat('en-US', { timeZone: value });
		return true;
	} catch {
		return false;
	}
}, 'Enter a valid IANA timezone.');

export const ConfigRegistry = {
	'listing-billing.trial_period_days': z.number().int().positive(),
	'listing-billing.grace_period_days': z.number().int().positive(),
	'listing-billing.listing_price_cents': z.number().int().nonnegative(),
	'listing-billing.featuring_price_cents': z.number().int().nonnegative(),
	'listing-billing.dunning_offset_days': z.array(z.number().int().nonnegative()),
	'listing-billing.enabled_rails': uniqueList(PAYMENT_RAIL_IDS),
	'listing-billing.voucher_issuers': uniqueList(VOUCHER_ISSUER_IDS),
	'listing-billing.eft_bank_name': z.string().trim().max(80),
	'listing-billing.eft_account_name': z.string().trim().max(80),
	'listing-billing.eft_account_number': optionalDigits(6, 16, 'Account number'),
	'listing-billing.eft_branch_code': optionalDigits(6, 6, 'Branch code'),
	'listing-billing.eft_account_type': z.enum(['current', 'savings']),
	'listing-billing.eft_reference_validity_days': z.number().int().positive(),
	'listing-billing.top_up_reminder_days': z.number().int().positive(),
	'listing-billing.voucher_max_attempts_per_hour': z.number().int().positive(),
	'listing-billing.lapse_paused': z.boolean(),
	'provider-availability.expiry_minutes': z.number().int().positive(),
	'provider-availability.reminder_lead_minutes': z.number().int().positive(),
	'provider-availability.active_week_window_days': z.number().int().positive(),
	'provider-reviews.highly_rated_min_average': z.number().min(1).max(5),
	'provider-reviews.highly_rated_min_reviews': z.number().int().nonnegative(),
	'direct-messaging.response_time_window_days': z.number().int().positive(),
	'user-notifications.batch_window_minutes': z.number().int().positive(),
	'user-notifications.email_unread_delay_minutes': z.number().int().positive(),
	'platform-configuration.operating_timezone': ianaTz,
	'platform-configuration.safety_info_html': z.string().min(1)
} as const;

export type ConfigKey = keyof typeof ConfigRegistry;
export type ConfigValue<K extends ConfigKey> = z.infer<(typeof ConfigRegistry)[K]>;
export type ConfigSnapshot = { [K in ConfigKey]: ConfigValue<K> };

/** Settings are one audited aggregate, so every config change shares this audit target. */
export const PLATFORM_CONFIG_AUDIT_TARGET_ID = '00000000-0000-7000-8000-000000000000';

/**
 * Commercial settings whose launch value is a release input owned by the deployment, not by the
 * code. The deployment supplies them; an admin can still take them over from the console.
 */
export const DEPLOYMENT_DEFAULT_KEYS = [
	'listing-billing.listing_price_cents',
	'listing-billing.featuring_price_cents'
] as const satisfies readonly ConfigKey[];

export type DeploymentDefaultKey = (typeof DEPLOYMENT_DEFAULT_KEYS)[number];
export type BuiltInConfigKey = Exclude<ConfigKey, DeploymentDefaultKey>;

export function isDeploymentDefaultKey(key: ConfigKey): key is DeploymentDefaultKey {
	return (DEPLOYMENT_DEFAULT_KEYS as readonly ConfigKey[]).includes(key);
}

export const CONFIG_DEFAULTS: { [K in BuiltInConfigKey]: ConfigValue<K> } = {
	'listing-billing.trial_period_days': 14,
	'listing-billing.grace_period_days': 7,
	'listing-billing.dunning_offset_days': [1, 3, 6],
	'listing-billing.enabled_rails': ['card', 'paystack_eft'],
	'listing-billing.voucher_issuers': [],
	'listing-billing.eft_bank_name': '',
	'listing-billing.eft_account_name': '',
	'listing-billing.eft_account_number': '',
	'listing-billing.eft_branch_code': '',
	'listing-billing.eft_account_type': 'current',
	'listing-billing.eft_reference_validity_days': 14,
	'listing-billing.top_up_reminder_days': 3,
	'listing-billing.voucher_max_attempts_per_hour': 5,
	'listing-billing.lapse_paused': false,
	'provider-availability.expiry_minutes': 240,
	'provider-availability.reminder_lead_minutes': 15,
	'provider-availability.active_week_window_days': 7,
	'provider-reviews.highly_rated_min_average': 4.5,
	'provider-reviews.highly_rated_min_reviews': 3,
	'direct-messaging.response_time_window_days': 30,
	'user-notifications.batch_window_minutes': 5,
	'user-notifications.email_unread_delay_minutes': 5,
	'platform-configuration.operating_timezone': 'Africa/Johannesburg',
	'platform-configuration.safety_info_html':
		'<p>Meet in a public, professional setting. Trust your instincts. Report anyone who makes you feel unsafe.</p>'
};

export const CONFIG_KEYS = Object.keys(ConfigRegistry) as ConfigKey[];

export function isConfigKey(key: string): key is ConfigKey {
	return key in ConfigRegistry;
}

export type CrossKeyIssue = { path: string; message: string };

export function validateCrossKeys(values: ConfigSnapshot): CrossKeyIssue[] {
	const issues: CrossKeyIssue[] = [];
	if (
		values['provider-availability.reminder_lead_minutes'] >=
		values['provider-availability.expiry_minutes']
	) {
		issues.push({
			path: 'provider-availability.reminder_lead_minutes',
			message: 'Reminder lead must be shorter than availability expiry.'
		});
	}
	const grace = values['listing-billing.grace_period_days'];
	for (const offset of values['listing-billing.dunning_offset_days']) {
		if (offset >= grace) {
			issues.push({
				path: 'listing-billing.dunning_offset_days',
				message: 'Each dunning offset must be within the grace period.'
			});
			break;
		}
	}
	const rails = values['listing-billing.enabled_rails'];
	if (rails.length === 0) {
		issues.push({
			path: 'listing-billing.enabled_rails',
			message: 'Keep at least one way to pay switched on.'
		});
	}
	if (rails.includes('manual_eft')) {
		const missing = EFT_BANK_DETAIL_KEYS.filter((key) => values[key].trim() === '');
		if (missing.length > 0) {
			issues.push({
				path: missing[0]!,
				message: 'Fill in every bank detail before switching on bank transfer (EFT).'
			});
		}
	}
	if (rails.includes('voucher') && values['listing-billing.voucher_issuers'].length === 0) {
		issues.push({
			path: 'listing-billing.voucher_issuers',
			message: 'Choose at least one voucher type before switching on vouchers.'
		});
	}
	if (values['listing-billing.top_up_reminder_days'] >= 28) {
		issues.push({
			path: 'listing-billing.top_up_reminder_days',
			message: 'The top-up reminder must come less than 28 days before the month ends.'
		});
	}
	return issues;
}

export const EFT_BANK_DETAIL_KEYS = [
	'listing-billing.eft_bank_name',
	'listing-billing.eft_account_name',
	'listing-billing.eft_account_number',
	'listing-billing.eft_branch_code'
] as const satisfies readonly ConfigKey[];
