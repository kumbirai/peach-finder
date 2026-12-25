import type { RenewalMode } from './payment-rails';

export type GraceReason =
	'payment_failed' | 'trial_ended' | 'top_up_due' | 'renewal_cancelled' | 'holiday_ended';

/** What the daily job does with a listing or featuring period that has run out (billing LLD §5). */
export type RenewalPlan =
	| { action: 'pay_from_credit' }
	| { action: 'charge_card' }
	| { action: 'await_pending_charge' }
	| { action: 'lapse'; graceReason: GraceReason };

export function planRenewal(input: {
	/** Why cover ended: the free period ran out, or a paid month did. */
	endedCover: 'trial' | 'paid_period';
	creditBalanceCents: number;
	priceCents: number;
	renewalMode: RenewalMode;
	cardRailAvailable: boolean;
	/** A card charge for this period is already in flight (outcome not yet known). */
	hasPendingCardCharge: boolean;
	cancelAtPeriodEnd: boolean;
}): RenewalPlan {
	if (input.cancelAtPeriodEnd) {
		return { action: 'lapse', graceReason: 'renewal_cancelled' };
	}
	if (input.creditBalanceCents >= input.priceCents) {
		return { action: 'pay_from_credit' };
	}
	if (input.renewalMode === 'card' && input.cardRailAvailable) {
		return input.hasPendingCardCharge
			? { action: 'await_pending_charge' }
			: { action: 'charge_card' };
	}
	if (input.endedCover === 'trial') {
		return { action: 'lapse', graceReason: 'trial_ended' };
	}
	return { action: 'lapse', graceReason: 'top_up_due' };
}

export type LapsePauseSync = 'open' | 'close' | 'none';

/** Keeps the stored billing-holiday periods in step with the `lapse_paused` setting (FR-MONET-12). */
export function planLapsePauseSync(input: {
	configPaused: boolean;
	hasOpenPause: boolean;
}): LapsePauseSync {
	if (input.configPaused && !input.hasOpenPause) return 'open';
	if (!input.configPaused && input.hasOpenPause) return 'close';
	return 'none';
}
