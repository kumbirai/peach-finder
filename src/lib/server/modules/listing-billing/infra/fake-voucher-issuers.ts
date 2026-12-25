import { Err, Ok, type Result, type UseCaseError } from '../../../shared/result';
import type { VoucherIssuer, VoucherLookup, VoucherRedemption } from '../app/ports';
import type { VoucherIssuerId } from '../domain/payment-rails';

type FakeVoucher = {
	valueCents: number;
	/** When set, the next redemption succeeds at the issuer but the response is lost. */
	loseNextResponse: boolean;
};

type FakeIssuerSpec = { pinLengths: readonly number[]; supportsPartialRedemption: boolean };

/**
 * The shapes the fakes enforce. 1Voucher re-issues unused value as change, so it redeems exactly the
 * amount due; OTT and BluVoucher are modelled as full-value redemption. Real issuer adapters must
 * declare their own PIN lengths and partial-redemption support from the issuer's API contract
 * (billing LLD §12 Q6) — these values are not a claim about the real issuers.
 */
export const FAKE_ISSUER_SPECS: Record<VoucherIssuerId, FakeIssuerSpec> = {
	'1voucher': { pinLengths: [16], supportsPartialRedemption: true },
	ott: { pinLengths: [12], supportsPartialRedemption: false },
	bluvoucher: { pinLengths: [16], supportsPartialRedemption: false }
};

/** Dev/test voucher issuer (never in production — see payment-adapters.ts). */
export class FakeVoucherIssuer implements VoucherIssuer {
	readonly pinLengths: readonly number[];
	readonly supportsPartialRedemption: boolean;
	private readonly vouchers = new Map<string, FakeVoucher>();
	private readonly redemptions = new Map<string, { issuerTxnRef: string; redeemedCents: number }>();

	constructor(readonly issuer: VoucherIssuerId) {
		this.pinLengths = FAKE_ISSUER_SPECS[issuer].pinLengths;
		this.supportsPartialRedemption = FAKE_ISSUER_SPECS[issuer].supportsPartialRedemption;
	}

	/** Dev helper: mint a voucher. */
	issue(pin: string, valueCents: number, options: { loseNextResponse?: boolean } = {}): void {
		this.vouchers.set(pin, { valueCents, loseNextResponse: options.loseNextResponse ?? false });
	}

	async redeem(input: {
		pin: string;
		amountCents: number;
		merchantRef: string;
	}): Promise<Result<VoucherRedemption, UseCaseError>> {
		const voucher = this.vouchers.get(input.pin);
		if (!voucher || voucher.valueCents <= 0) return Ok({ status: 'rejected' });
		const redeemedCents = this.supportsPartialRedemption
			? Math.min(voucher.valueCents, input.amountCents)
			: voucher.valueCents;
		voucher.valueCents -= redeemedCents;
		const redemption = {
			// Unique across restarts: the payment ledger outlives this in-memory fake.
			issuerTxnRef: `${this.issuer}_txn_${crypto.randomUUID()}`,
			redeemedCents
		};
		this.redemptions.set(input.merchantRef, redemption);
		if (voucher.loseNextResponse) {
			voucher.loseNextResponse = false;
			return Err({ kind: 'unavailable', dependency: 'voucher_issuer' });
		}
		return Ok({ status: 'redeemed', ...redemption });
	}

	async lookup(merchantRef: string): Promise<Result<VoucherLookup, UseCaseError>> {
		const redemption = this.redemptions.get(merchantRef);
		return Ok(redemption ? { status: 'redeemed', ...redemption } : { status: 'not_redeemed' });
	}

	reset(): void {
		this.vouchers.clear();
		this.redemptions.clear();
	}
}

const fakes = new Map<VoucherIssuerId, FakeVoucherIssuer>();

export function getFakeVoucherIssuer(issuer: VoucherIssuerId): FakeVoucherIssuer {
	let fake = fakes.get(issuer);
	if (!fake) {
		fake = new FakeVoucherIssuer(issuer);
		fakes.set(issuer, fake);
	}
	return fake;
}
