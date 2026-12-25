import type { InvoiceLineItem } from './invoice';

/** Rails a provider can pay on (FR-MONET-10). `credit` is internal: it settles from account credit. */
export const PAYMENT_RAILS = [
	'card',
	'paystack_eft',
	'open_banking',
	'voucher',
	'manual_eft'
] as const;
export type PaymentRail = (typeof PAYMENT_RAILS)[number];
export type SettlementRail = PaymentRail | 'credit';

/** Rails paid one month at a time (everything but the saved card). */
export type TopUpRail = Exclude<PaymentRail, 'card'>;

export const VOUCHER_ISSUERS = ['1voucher', 'ott', 'bluvoucher'] as const;
export type VoucherIssuerId = (typeof VOUCHER_ISSUERS)[number];

/** 'card' renews by charging the saved authorization; 'prepaid' is paid a month at a time. */
export type RenewalMode = 'card' | 'prepaid';

export function renewalModeFor(input: { hasCardAuthorization: boolean }): RenewalMode {
	return input.hasCardAuthorization ? 'card' : 'prepaid';
}

/** Idempotency namespaces for `processed_payment_events` — one per external system. */
export type PaymentEventSource = 'paystack' | 'open_banking' | 'voucher' | 'manual_eft' | 'credit';

export const RAIL_LABELS: Record<SettlementRail, string> = {
	card: 'Saved card',
	paystack_eft: 'Instant EFT or Capitec Pay',
	open_banking: 'Instant EFT from your banking app',
	voucher: 'Prepaid voucher',
	manual_eft: 'Bank transfer (EFT)',
	credit: 'Account credit'
};

export const VOUCHER_ISSUER_LABELS: Record<VoucherIssuerId, string> = {
	'1voucher': '1Voucher',
	ott: 'OTT Voucher',
	bluvoucher: 'BluVoucher'
};

export function isPaymentRail(value: string): value is PaymentRail {
	return (PAYMENT_RAILS as readonly string[]).includes(value);
}

export function isVoucherIssuer(value: string): value is VoucherIssuerId {
	return (VOUCHER_ISSUERS as readonly string[]).includes(value);
}

/**
 * A rail is offered only when platform config enables it *and* the deployment can actually take
 * money on it (adapter credentials present, EFT bank details complete). Order follows PAYMENT_RAILS.
 */
export function offeredRails(input: {
	enabled: readonly PaymentRail[];
	operational: ReadonlySet<PaymentRail>;
}): PaymentRail[] {
	return PAYMENT_RAILS.filter(
		(rail) => input.enabled.includes(rail) && input.operational.has(rail)
	);
}

/** Voucher issuers offered: enabled in config and with a working adapter. */
export function offeredVoucherIssuers(input: {
	enabled: readonly VoucherIssuerId[];
	operational: ReadonlySet<VoucherIssuerId>;
}): VoucherIssuerId[] {
	return VOUCHER_ISSUERS.filter(
		(issuer) => input.enabled.includes(issuer) && input.operational.has(issuer)
	);
}

export function settlementSourceForRail(rail: SettlementRail): PaymentEventSource {
	switch (rail) {
		case 'card':
		case 'paystack_eft':
			return 'paystack';
		case 'open_banking':
			return 'open_banking';
		case 'voucher':
			return 'voucher';
		case 'manual_eft':
			return 'manual_eft';
		case 'credit':
			return 'credit';
	}
}

/** States in which a one-month payment for the line item is accepted. */
export function isPayableState(lineItem: InvoiceLineItem, listingState: string): boolean {
	if (lineItem === 'listing') {
		return ['free_listed', 'paid_listed', 'grace', 'unpublished'].includes(listingState);
	}
	return ['free_listed', 'paid_listed'].includes(listingState);
}
