export type FeaturingState = 'active' | 'lapsed';

/** `not_renewed`: a prepaid featuring month ended without a top-up (FR-MONET-10). */
export type FeaturingLapseReason =
	'cancelled' | 'payment_failed' | 'not_renewed' | 'listing_lapsed';

export const FEATURABLE_LISTING_STATES = ['free_listed', 'paid_listed'] as const;

export function isFeaturableListingState(state: string): boolean {
	return (FEATURABLE_LISTING_STATES as readonly string[]).includes(state);
}

export function canPurchaseFeaturing(input: {
	listingState: string;
	hasActiveFeaturing: boolean;
	/** A saved card, or at least one non-card rail the provider can pay on. */
	hasWayToPay: boolean;
}): boolean {
	return (
		isFeaturableListingState(input.listingState) && !input.hasActiveFeaturing && input.hasWayToPay
	);
}

export function canCancelFeaturingRenewal(input: {
	active: boolean;
	currentPeriodEndsAt: string | null;
	cancelAtPeriodEnd: boolean;
}): boolean {
	return input.active && input.currentPeriodEndsAt !== null && !input.cancelAtPeriodEnd;
}
