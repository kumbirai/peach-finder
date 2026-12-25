import { and, eq } from 'drizzle-orm';
import type { Transaction } from '../../../db';
import { writeAudit } from '../../../shared/audit';
import type { DomainEvent } from '../../../shared/events';
import { newId, type InvoiceId, type ProviderProfileId } from '../../../shared/ids';
import { publish } from '../../../shared/outbox';
import { isFeaturableListingState, type FeaturingLapseReason } from '../domain/featuring-state';
import { featuringCoverHasEnded } from '../domain/subscription-state';
import { periodEndAfterPayment } from '../domain/payment-allocation';
import type { SettlementRail } from '../domain/payment-rails';
import { featuringActivatedEvent, featuringLapsedEvent } from './billing-events';
import { featuringAddons, listings } from './schema';

export type FeaturingTransitionResult = {
	applied: boolean;
	providerProfileId: ProviderProfileId;
	events: DomainEvent[];
};

async function lockActiveFeaturing(tx: Transaction, providerProfileId: ProviderProfileId) {
	const rows = await tx
		.select()
		.from(featuringAddons)
		.where(
			and(
				eq(featuringAddons.providerProfileId, providerProfileId),
				eq(featuringAddons.state, 'active')
			)
		)
		.for('update');
	return rows[0] ?? null;
}

/**
 * A paid featuring invoice, on any rail: renews the active add-on from the end of its current
 * month (paying early never loses days) or activates a new one. Featuring needs a live listing;
 * nothing hidden can be featured (FR-MONET-05), so otherwise nothing is applied.
 */
export async function applyFeaturingPayment(
	tx: Transaction,
	input: {
		providerProfileId: ProviderProfileId;
		invoiceId: InvoiceId;
		rail: SettlementRail;
		now: Date;
		correlationId: string;
	}
): Promise<FeaturingTransitionResult> {
	const listingRows = await tx
		.select({ state: listings.state })
		.from(listings)
		.where(eq(listings.providerProfileId, input.providerProfileId))
		.for('update');
	const listingState = listingRows[0]?.state;
	if (!listingState || !isFeaturableListingState(listingState)) {
		return { applied: false, providerProfileId: input.providerProfileId, events: [] };
	}

	const active = await lockActiveFeaturing(tx, input.providerProfileId);
	const periodEnd = periodEndAfterPayment({
		now: input.now,
		coveredUntil: active?.currentPeriodEndsAt ?? null
	});

	if (active) {
		await tx
			.update(featuringAddons)
			.set({ currentPeriodEndsAt: periodEnd, cancelAtPeriodEnd: false, updatedAt: input.now })
			.where(eq(featuringAddons.id, active.id));
		await auditFeaturing(tx, {
			featuringId: active.id,
			from: 'active',
			to: 'active',
			kind: 'featuring_renewal',
			metadata: { invoiceId: input.invoiceId, rail: input.rail },
			correlationId: input.correlationId
		});
		return { applied: true, providerProfileId: input.providerProfileId, events: [] };
	}

	const featuringId = newId();
	await tx.insert(featuringAddons).values({
		id: featuringId,
		providerProfileId: input.providerProfileId,
		state: 'active',
		currentPeriodEndsAt: periodEnd,
		cancelAtPeriodEnd: false,
		createdAt: input.now,
		updatedAt: input.now
	});
	await auditFeaturing(tx, {
		featuringId,
		from: 'none',
		to: 'active',
		kind: 'featuring_purchase',
		metadata: { invoiceId: input.invoiceId, rail: input.rail },
		correlationId: input.correlationId
	});
	const event = featuringActivatedEvent(input.providerProfileId, input.correlationId, input.now);
	await publish(tx, event);
	return { applied: true, providerProfileId: input.providerProfileId, events: [event] };
}

export async function forceLapseFeaturing(
	tx: Transaction,
	input: {
		providerProfileId: ProviderProfileId;
		now: Date;
		correlationId: string;
		reason: FeaturingLapseReason;
	}
): Promise<FeaturingTransitionResult> {
	const row = await lockActiveFeaturing(tx, input.providerProfileId);
	if (!row) {
		return { applied: false, providerProfileId: input.providerProfileId, events: [] };
	}
	if (
		input.reason !== 'listing_lapsed' &&
		!featuringCoverHasEnded(row.currentPeriodEndsAt, input.now)
	) {
		return { applied: false, providerProfileId: input.providerProfileId, events: [] };
	}

	await tx
		.update(featuringAddons)
		.set({
			state: 'lapsed',
			currentPeriodEndsAt: null,
			cancelAtPeriodEnd: false,
			updatedAt: input.now
		})
		.where(eq(featuringAddons.id, row.id));
	await auditFeaturing(tx, {
		featuringId: row.id,
		from: 'active',
		to: 'lapsed',
		kind: 'featuring_lapsed',
		metadata: { reason: input.reason },
		correlationId: input.correlationId
	});
	const event = featuringLapsedEvent(
		input.providerProfileId,
		input.reason,
		input.correlationId,
		input.now
	);
	await publish(tx, event);
	return { applied: true, providerProfileId: input.providerProfileId, events: [event] };
}

async function auditFeaturing(
	tx: Transaction,
	input: {
		featuringId: string;
		from: string;
		to: string;
		kind: string;
		metadata: Record<string, unknown>;
		correlationId: string;
	}
): Promise<void> {
	await writeAudit(tx, {
		actorId: null,
		actorRole: 'system',
		action: 'listing-billing.state_transition',
		targetType: 'featuring_addon',
		targetId: input.featuringId,
		metadata: { from: input.from, to: input.to, kind: input.kind, ...input.metadata },
		correlationId: input.correlationId
	});
}
