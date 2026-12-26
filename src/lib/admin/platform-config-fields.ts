import type { ConfigKey } from '$lib/server/modules/platform-configuration';

export type ConfigSectionId =
	'billing' | 'payments' | 'availability' | 'reviews' | 'messaging' | 'notifications' | 'platform';

export type ConfigInputType =
	'number' | 'rands' | 'text' | 'textarea' | 'dunning' | 'choice' | 'list';

export type ConfigOption = { value: string; label: string };

export type ConfigFieldMeta = {
	key: ConfigKey;
	label: string;
	section: ConfigSectionId;
	inputType: ConfigInputType;
	help?: string;
	readOnly?: boolean;
	/** For `choice` (pick one) and `list` (comma-separated, each from these values). */
	options?: readonly ConfigOption[];
	/** Text fields that may be left empty (e.g. bank details before EFT is switched on). */
	optional?: boolean;
};

const PAYMENT_RAIL_OPTIONS: readonly ConfigOption[] = [
	{ value: 'card', label: 'Saved card' },
	{ value: 'paystack_eft', label: 'Paystack instant EFT / Capitec Pay' },
	{ value: 'open_banking', label: 'Open-banking instant EFT' },
	{ value: 'voucher', label: 'Prepaid vouchers' },
	{ value: 'manual_eft', label: 'Bank transfer (EFT)' }
];

const VOUCHER_ISSUER_OPTIONS: readonly ConfigOption[] = [
	{ value: '1voucher', label: '1Voucher' },
	{ value: 'ott', label: 'OTT Voucher' },
	{ value: 'bluvoucher', label: 'BluVoucher' }
];

export const CONFIG_SECTION_LABELS: Record<ConfigSectionId, string> = {
	billing: 'Billing & pricing',
	payments: 'Ways to pay',
	availability: 'Availability',
	reviews: 'Highly rated threshold',
	messaging: 'Response time',
	notifications: 'Notifications',
	platform: 'Platform'
};

export const CONFIG_FIELDS: ConfigFieldMeta[] = [
	{
		key: 'listing-billing.trial_period_days',
		label: 'Free trial length (days)',
		section: 'billing',
		inputType: 'number',
		help: 'How long new listings stay free before billing starts.'
	},
	{
		key: 'listing-billing.grace_period_days',
		label: 'Grace period (days)',
		section: 'billing',
		inputType: 'number'
	},
	{
		key: 'listing-billing.listing_price_cents',
		label: 'Listing price per month',
		section: 'billing',
		inputType: 'rands',
		help: 'In rands, for example 199 or 199.50. Stored in cents.'
	},
	{
		key: 'listing-billing.featuring_price_cents',
		label: 'Featuring price per month',
		section: 'billing',
		inputType: 'rands',
		help: 'In rands, for example 99 or 99.50. Stored in cents.'
	},
	{
		key: 'listing-billing.dunning_offset_days',
		label: 'Dunning schedule (days into grace)',
		section: 'billing',
		inputType: 'dunning',
		help: 'Comma-separated days; each must be less than the grace period.'
	},
	{
		key: 'listing-billing.lapse_paused',
		label: 'Billing holiday',
		section: 'billing',
		inputType: 'choice',
		options: [
			{ value: 'false', label: 'Off — billing runs normally' },
			{ value: 'true', label: 'On — nobody lapses for non-payment' }
		],
		help: 'Turn on when a payment provider is lost. Turning it off gives everyone in grace a full new grace period.'
	},
	{
		key: 'listing-billing.enabled_rails',
		label: 'Ways to pay offered',
		section: 'payments',
		inputType: 'list',
		options: PAYMENT_RAIL_OPTIONS,
		help: 'Comma-separated: card, paystack_eft, open_banking, voucher, manual_eft. A way to pay only shows when this deployment can also take money on it.'
	},
	{
		key: 'listing-billing.voucher_issuers',
		label: 'Voucher types accepted',
		section: 'payments',
		inputType: 'list',
		options: VOUCHER_ISSUER_OPTIONS,
		help: 'Comma-separated: 1voucher, ott, bluvoucher. Leave empty while vouchers are off.'
	},
	{
		key: 'listing-billing.eft_bank_name',
		label: 'EFT bank name',
		section: 'payments',
		inputType: 'text',
		optional: true
	},
	{
		key: 'listing-billing.eft_account_name',
		label: 'EFT account name',
		section: 'payments',
		inputType: 'text',
		optional: true
	},
	{
		key: 'listing-billing.eft_account_number',
		label: 'EFT account number',
		section: 'payments',
		inputType: 'text',
		optional: true,
		help: 'Digits only.'
	},
	{
		key: 'listing-billing.eft_branch_code',
		label: 'EFT branch code',
		section: 'payments',
		inputType: 'text',
		optional: true,
		help: 'Six digits.'
	},
	{
		key: 'listing-billing.eft_account_type',
		label: 'EFT account type',
		section: 'payments',
		inputType: 'choice',
		options: [
			{ value: 'current', label: 'Current / cheque' },
			{ value: 'savings', label: 'Savings' }
		]
	},
	{
		key: 'listing-billing.eft_reference_validity_days',
		label: 'EFT reference valid for (days)',
		section: 'payments',
		inputType: 'number',
		help: 'An unpaid EFT bill closes after this. A late payment still lands as account credit.'
	},
	{
		key: 'listing-billing.top_up_reminder_days',
		label: 'Top-up reminder (days before month ends)',
		section: 'payments',
		inputType: 'number'
	},
	{
		key: 'listing-billing.voucher_max_attempts_per_hour',
		label: 'Voucher attempts per provider per hour',
		section: 'payments',
		inputType: 'number'
	},
	{
		key: 'provider-availability.expiry_minutes',
		label: 'Availability expiry (minutes)',
		section: 'availability',
		inputType: 'number'
	},
	{
		key: 'provider-availability.reminder_lead_minutes',
		label: 'Expiry reminder lead (minutes)',
		section: 'availability',
		inputType: 'number',
		help: 'Must stay shorter than availability expiry.'
	},
	{
		key: 'provider-availability.active_week_window_days',
		label: 'Active-this-week window (days)',
		section: 'availability',
		inputType: 'number',
		readOnly: true,
		help: 'Computed rule — not editable from the console.'
	},
	{
		key: 'provider-reviews.highly_rated_min_average',
		label: 'Minimum average rating',
		section: 'reviews',
		inputType: 'number'
	},
	{
		key: 'provider-reviews.highly_rated_min_reviews',
		label: 'Minimum review count',
		section: 'reviews',
		inputType: 'number'
	},
	{
		key: 'direct-messaging.response_time_window_days',
		label: 'Response-time window (days)',
		section: 'messaging',
		inputType: 'number'
	},
	{
		key: 'user-notifications.batch_window_minutes',
		label: 'Notification batch window (minutes)',
		section: 'notifications',
		inputType: 'number'
	},
	{
		key: 'user-notifications.email_unread_delay_minutes',
		label: 'Email unread delay (minutes)',
		section: 'notifications',
		inputType: 'number'
	},
	{
		key: 'platform-configuration.operating_timezone',
		label: 'Operating timezone (IANA)',
		section: 'platform',
		inputType: 'text'
	},
	{
		key: 'platform-configuration.safety_info_html',
		label: 'Safety page copy (HTML)',
		section: 'platform',
		inputType: 'textarea',
		help: 'Sanitized on save; shown on the public safety page.'
	}
];

/** Prices are stored in integer cents but entered in rands, so nobody types 9900 for R99 (A-05). */
export const RAND_CONFIG_KEYS = new Set<ConfigKey>(
	CONFIG_FIELDS.filter((field) => field.inputType === 'rands').map((field) => field.key)
);

/** "99", "R99", "99.5", "1 200,50" → cents; null when the text is not a valid amount. */
export function parseRandsToCents(raw: string): number | null {
	const compact = raw
		.trim()
		.replace(/^r\s*/i, '')
		.replace(/[\s\u00a0]/g, '')
		.replace(',', '.');
	if (!/^\d+(\.\d{1,2})?$/.test(compact)) return null;
	const [whole, fraction = ''] = compact.split('.');
	return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

export function centsToRandsInput(cents: number): string {
	return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

/** Config keys whose numeric form values may include a fractional part. */
const FRACTIONAL_CONFIG_KEYS = new Set<ConfigKey>(['provider-reviews.highly_rated_min_average']);

export const LEXICON_ENTRY_TYPE_LABELS: Record<string, string> = {
	service_term: 'Service term',
	language: 'Language',
	intent_availability: 'Availability intent',
	intent_rating: 'Rating intent',
	intent_verification: 'Verification intent',
	intent_proximity: 'Proximity intent',
	synonym: 'Synonym'
};

function fieldFor(key: ConfigKey): ConfigFieldMeta | undefined {
	return CONFIG_FIELDS.find((field) => field.key === key);
}

export function configValueToFormString(key: ConfigKey, value: unknown): string {
	if (
		(key === 'listing-billing.dunning_offset_days' || fieldFor(key)?.inputType === 'list') &&
		Array.isArray(value)
	) {
		return value.join(', ');
	}
	if (key === 'platform-configuration.safety_info_html' && typeof value === 'string') {
		return value;
	}
	if (RAND_CONFIG_KEYS.has(key) && typeof value === 'number') {
		return centsToRandsInput(value);
	}
	return value === undefined || value === null ? '' : String(value);
}

export function parseConfigFormValue(
	key: ConfigKey,
	raw: string
): { ok: true; value: unknown } | { ok: false; message: string } {
	const trimmed = raw.trim();
	const field = fieldFor(key);
	if (field?.inputType === 'list') {
		const allowed = new Set((field.options ?? []).map((option) => option.value));
		const parts = trimmed
			? trimmed
					.split(',')
					.map((part) => part.trim())
					.filter(Boolean)
			: [];
		const unknown = parts.find((part) => !allowed.has(part));
		if (unknown) return { ok: false, message: `"${unknown}" is not one of the options.` };
		return { ok: true, value: parts };
	}
	if (field?.inputType === 'choice') {
		if (!(field.options ?? []).some((option) => option.value === trimmed)) {
			return { ok: false, message: 'Choose one of the options.' };
		}
		if (trimmed === 'true' || trimmed === 'false') return { ok: true, value: trimmed === 'true' };
		return { ok: true, value: trimmed };
	}
	if (field?.optional && field.inputType === 'text') {
		return { ok: true, value: trimmed };
	}
	if (key === 'listing-billing.dunning_offset_days') {
		if (!trimmed) {
			return { ok: false, message: 'Enter at least one day offset.' };
		}
		const parts = trimmed.split(',').map((part) => part.trim());
		if (parts.some((part) => !/^\d+$/.test(part))) {
			return { ok: false, message: 'Use comma-separated whole numbers.' };
		}
		return { ok: true, value: parts.map((part) => Number.parseInt(part, 10)) };
	}
	if (key === 'platform-configuration.safety_info_html') {
		if (!trimmed) return { ok: false, message: 'Safety copy cannot be empty.' };
		return { ok: true, value: trimmed };
	}
	if (key === 'platform-configuration.operating_timezone') {
		if (!trimmed) return { ok: false, message: 'Enter a timezone.' };
		return { ok: true, value: trimmed };
	}
	if (!trimmed) {
		return { ok: false, message: 'Enter a value.' };
	}
	if (RAND_CONFIG_KEYS.has(key)) {
		const cents = parseRandsToCents(trimmed);
		return cents == null
			? { ok: false, message: 'Enter an amount in rands, such as 99 or 99.50.' }
			: { ok: true, value: cents };
	}
	const number = Number(trimmed);
	if (!Number.isFinite(number)) {
		return { ok: false, message: 'Enter a valid number.' };
	}
	if (!FRACTIONAL_CONFIG_KEYS.has(key) && !Number.isInteger(number)) {
		return { ok: false, message: 'Enter a whole number.' };
	}
	return { ok: true, value: number };
}

export function defaultMapsToForLexiconType(
	entryType: string,
	serviceTagId?: string
): Record<string, unknown> {
	switch (entryType) {
		case 'service_term':
			return { serviceTagId: serviceTagId ?? '' };
		case 'language':
			return { language: 'en' };
		case 'intent_availability':
			return { filter: 'available_now' };
		case 'intent_rating':
			return { filter: 'highly_rated' };
		case 'intent_verification':
			return { filter: 'verified' };
		case 'intent_proximity':
			return { filter: 'near_me' };
		case 'synonym':
			return { of: '' };
		default:
			return {};
	}
}
