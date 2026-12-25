import { eq } from 'drizzle-orm';
import type { Transaction } from '../../../db';
import { writeAudit } from '../../../shared/audit';
import type { DomainEvent } from '../../../shared/events';
import type { InvoiceId, ProviderProfileId } from '../../../shared/ids';
import { publish } from '../../../shared/outbox';
import { getConfig } from '../../platform-configuration';
import { periodEndAfterPayment } from '../domain/payment-allocation';
import type { SettlementRail } from '../domain/payment-rails';
import type { GraceReason } from '../domain/renewal-plan';
import {
	graceEndsAt,
	graceHasExpired,
	listingCoverHasEnded,
	type ListingState
} from '../domain/subscription-state';
import {
	graceEnteredEvent,
	listingLapsedEvent,
	paymentFailedEvent,
	subscriptionActivatedEvent
} from './billing-events';
import { forceLapseFeaturing } from './featuring-transitions';
import { listings } from './schema';

export type ListingRow = typeof listings.$inferSelect;

export type TransitionResult = {
	applied: boolean;
	providerProfileId: ProviderProfileId;
	previousState: string;
	newState: string;
	events: DomainEvent[];
};

export async function lockListing(
	tx: Transaction,
	providerProfileId: ProviderProfileId
): Promise<ListingRow | null> {
	const rows = await tx
		.select()
		.from(listings)
		.where(eq(listings.providerProfileId, providerProfileId))
		.for('update');
	return rows[0] ?? null;
}

function unchanged(providerProfileId: ProviderProfileId, state: string): TransitionResult {
	return { applied: false, providerProfileId, previousState: state, newState: state, events: [] };
}

async function commitTransition(
	tx: Transaction,
	input: {
		row: ListingRow;
		updates: Partial<typeof listings.$inferInsert>;
		newState: ListingState;
		kind: string;
		events: DomainEvent[];
		metadata?: Record<string, unknown>;
		now: Date;
		correlationId: string;
	}
): Promise<TransitionResult> {
	const providerProfileId = input.row.providerProfileId as ProviderProfileId;
	await tx
		.update(listings)
		.set({ ...input.updates, state: input.newState, updatedAt: input.now })
		.where(eq(listings.providerProfileId, providerProfileId));
	await writeAudit(tx, {
		actorId: null,
		actorRole: 'system',
		action: 'listing-billing.state_transition',
		targetType: 'subscription',
		targetId: providerProfileId,
		metadata: { from: input.row.state, to: input.newState, kind: input.kind, ...input.metadata },
		correlationId: input.correlationId
	});
	for (const event of input.events) {
		await publish(tx, event);
	}
	return {
		applied: true,
		providerProfileId,
		previousState: input.row.state,
		newState: input.newState,
		events: input.events
	};
}

/** Transitions #3 (free period over) and #5 (paid month over). The listing stays live in grace. */
export async function enterGrace(
	tx: Transaction,
	input: {
		providerProfileId: ProviderProfileId;
		from: 'free_listed' | 'paid_listed';
		reason: GraceReason;
		now: Date;
		correlationId: string;
	}
): Promise<TransitionResult> {
	const row = await lockListing(tx, input.providerProfileId);
	if (!row || row.state !== input.from) {
		return unchanged(input.providerProfileId, row?.state ?? 'missing');
	}
	if (
		!listingCoverHasEnded({
			state: row.state,
			trialEndsAt: row.trialEndsAt,
			currentPeriodEndsAt: row.currentPeriodEndsAt,
			now: input.now
		})
	) {
		return unchanged(input.providerProfileId, row.state);
	}
	await forceLapseFeaturing(tx, {
		providerProfileId: input.providerProfileId,
		now: input.now,
		correlationId: input.correlationId,
		reason: 'listing_lapsed'
	});
	const endsAt = graceEndsAt(input.now, getConfig('listing-billing.grace_period_days'));
	return commitTransition(tx, {
		row,
		updates: {
			graceEndsAt: endsAt,
			trialEndsAt: null,
			currentPeriodEndsAt: null,
			cancelAtPeriodEnd: false
		},
		newState: 'grace',
		kind: `${input.from}_to_grace`,
		events: [
			graceEnteredEvent(
				input.providerProfileId,
				endsAt,
				input.reason,
				input.correlationId,
				input.now
			)
		],
		metadata: { reason: input.reason },
		now: input.now,
		correlationId: input.correlationId
	});
}

/** Transition #7: grace ran out unpaid. The only billing path that takes a profile down. */
export async function unpublishAfterGrace(
	tx: Transaction,
	input: { providerProfileId: ProviderProfileId; now: Date; correlationId: string }
): Promise<TransitionResult> {
	const row = await lockListing(tx, input.providerProfileId);
	if (!row || row.state !== 'grace' || !graceHasExpired(row.graceEndsAt, input.now)) {
		return unchanged(input.providerProfileId, row?.state ?? 'missing');
	}
	await forceLapseFeaturing(tx, {
		providerProfileId: input.providerProfileId,
		now: input.now,
		correlationId: input.correlationId,
		reason: 'listing_lapsed'
	});
	return commitTransition(tx, {
		row,
		updates: {},
		newState: 'unpublished',
		kind: 'grace_to_unpublished',
		events: [listingLapsedEvent(input.providerProfileId, input.correlationId, input.now)],
		now: input.now,
		correlationId: input.correlationId
	});
}

/** What a listing is already covered until, or that it cannot take a listing payment at all. */
function currentCover(
	row: ListingRow
): { payable: true; coveredUntil: Date | null } | { payable: false } {
	switch (row.state) {
		case 'free_listed':
			return { payable: true, coveredUntil: row.trialEndsAt };
		case 'paid_listed':
			return { payable: true, coveredUntil: row.currentPeriodEndsAt };
		case 'grace':
		case 'unpublished':
			return { payable: true, coveredUntil: null };
		default:
			return { payable: false };
	}
}

/**
 * Transitions #2/#4/#6/#8 for a paid listing invoice, on any rail. Paying early never loses days:
 * the new month starts at the end of the free period or the current paid month. Republish after
 * a lapse is immediate — the `SubscriptionActivated`/`PaymentSucceeded` events drive it, with no
 * review step (FR-MONET-04).
 */
export async function applyListingPayment(
	tx: Transaction,
	input: {
		providerProfileId: ProviderProfileId;
		invoiceId: InvoiceId;
		rail: SettlementRail;
		now: Date;
		correlationId: string;
	}
): Promise<TransitionResult> {
	const row = await lockListing(tx, input.providerProfileId);
	if (!row) return unchanged(input.providerProfileId, 'missing');
	const cover = currentCover(row);
	if (!cover.payable) return unchanged(input.providerProfileId, row.state);
	const coveredUntil = cover.coveredUntil;

	const events: DomainEvent[] =
		row.state === 'paid_listed'
			? []
			: [subscriptionActivatedEvent(input.providerProfileId, input.correlationId, input.now)];
	return commitTransition(tx, {
		row,
		updates: {
			currentPeriodEndsAt: periodEndAfterPayment({ now: input.now, coveredUntil }),
			trialEndsAt: null,
			graceEndsAt: null,
			cancelAtPeriodEnd: false
		},
		newState: 'paid_listed',
		kind: `payment_from_${row.state}`,
		events,
		metadata: { invoiceId: input.invoiceId, rail: input.rail },
		now: input.now,
		correlationId: input.correlationId
	});
}

/**
 * A saved-card charge for the listing was declined. A live listing enters grace (transition #5,
 * or #3 when the free period just ended); a listing already in grace or unpublished only records
 * the failure so the provider can try another way to pay.
 */
export async function applyListingChargeFailure(
	tx: Transaction,
	input: {
		providerProfileId: ProviderProfileId;
		invoiceId: InvoiceId;
		amountCents: number;
		now: Date;
		correlationId: string;
	}
): Promise<TransitionResult> {
	const failed = paymentFailedEvent(
		{
			providerProfileId: input.providerProfileId,
			invoiceId: input.invoiceId,
			amountCents: input.amountCents,
			lineItem: 'listing'
		},
		input.correlationId,
		input.now
	);
	await publish(tx, failed);

	const row = await lockListing(tx, input.providerProfileId);
	if (!row) return unchanged(input.providerProfileId, 'missing');
	if (row.state !== 'free_listed' && row.state !== 'paid_listed') {
		return { ...unchanged(input.providerProfileId, row.state), events: [failed] };
	}
	if (
		!listingCoverHasEnded({
			state: row.state,
			trialEndsAt: row.trialEndsAt,
			currentPeriodEndsAt: row.currentPeriodEndsAt,
			now: input.now
		})
	) {
		return { ...unchanged(input.providerProfileId, row.state), events: [failed] };
	}
	const graced = await enterGrace(tx, {
		providerProfileId: input.providerProfileId,
		from: row.state,
		reason: 'payment_failed',
		now: input.now,
		correlationId: input.correlationId
	});
	return { ...graced, events: [failed, ...graced.events] };
}

/**
 * End of a billing holiday (FR-MONET-12): a listing in grace gets a full fresh grace period from
 * now, and `GraceEntered` restarts dunning from day 1.
 */
export async function rearmGrace(
	tx: Transaction,
	input: { providerProfileId: ProviderProfileId; now: Date; correlationId: string }
): Promise<TransitionResult> {
	const row = await lockListing(tx, input.providerProfileId);
	if (!row || row.state !== 'grace') {
		return unchanged(input.providerProfileId, row?.state ?? 'missing');
	}
	const endsAt = graceEndsAt(input.now, getConfig('listing-billing.grace_period_days'));
	return commitTransition(tx, {
		row,
		updates: { graceEndsAt: endsAt },
		newState: 'grace',
		kind: 'grace_rearmed',
		events: [
			graceEnteredEvent(
				input.providerProfileId,
				endsAt,
				'holiday_ended',
				input.correlationId,
				input.now
			)
		],
		metadata: { reason: 'holiday_ended' },
		now: input.now,
		correlationId: input.correlationId
	});
}
