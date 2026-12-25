import { and, eq, gt, lt, lte, or } from 'drizzle-orm';
import type { Database } from '../../../db';
import type { ProviderProfileId } from '../../../shared/ids';
import { log } from '../../../shared/logger';
import { publish } from '../../../shared/outbox';
import { getConfig } from '../../platform-configuration';
import { dispatchGraceDunningReminder } from '../../user-notifications';
import type { PaymentAdapters } from '../app/ports';
import type { InvoiceLineItem } from '../domain/invoice';
import type { PaymentProgress } from '../domain/payment-outcomes';
import { renewalModeFor } from '../domain/payment-rails';
import { planRenewal, type RenewalPlan } from '../domain/renewal-plan';
import { addDaysUtc, dayInGrace } from '../domain/subscription-state';
import { processDueAuthorizationRefunds } from './authorization-refunds';
import { enterGrace, unpublishAfterGrace, type ListingRow } from './billing-transitions';
import { topUpDueSoonEvent } from './billing-events';
import { chargeSavedCard, openInvoiceAfterCredit } from './card-charges';
import { getCreditBalance } from './credit-ledger';
import { forceLapseFeaturing } from './featuring-transitions';
import { findOpenInvoice, listStalePspAttempts, voidStaleOpenInvoices } from './invoice-write';
import { syncLapsePause } from './lapse-pause';
import { priceFor } from './pricing';
import { settlePspTransaction } from './psp-settlement';
import { railAvailability } from './rails-availability';
import { settleOverdueListingFromCredit } from './record-payment';
import { dunningDispatches, featuringAddons, listings, topUpReminders } from './schema';

export type BillingLifecycleTickResult = {
	pause: 'open' | 'close' | 'none';
	graceRearmed: number;
	trialToGrace: number;
	renewalToGrace: number;
	renewedFromCredit: number;
	renewedByCard: number;
	cardChargesPending: number;
	graceToUnpublished: number;
	dunningDispatched: number;
	featuringRenewed: number;
	featuringLapsed: number;
	topUpReminders: number;
	attemptsResolved: number;
	invoicesVoided: number;
	authorizationRefundsSent: number;
};

/** A PSP attempt this old with no outcome is checked with the PSP (webhooks can be lost). */
const STALE_ATTEMPT_MS = 15 * 60_000;

type TickContext = {
	db: Database;
	adapters: PaymentAdapters;
	now: Date;
	correlationId: string;
	cardRailAvailable: boolean;
	result: BillingLifecycleTickResult;
};

/**
 * The billing lifecycle job (billing LLD §5): re-derives every listing's state from stored facts,
 * so a missed webhook heals. Idempotent — each transition is guarded by the current state — and
 * safe to run as often as hourly. While a billing holiday is open, nobody enters grace, is
 * unpublished, or loses featuring for non-payment; payments, reminders and reconciliation go on.
 */
export async function runBillingLifecycleTick(
	db: Database,
	now: Date,
	correlationId: string,
	adapters: PaymentAdapters
): Promise<BillingLifecycleTickResult> {
	const result: BillingLifecycleTickResult = {
		pause: 'none',
		graceRearmed: 0,
		trialToGrace: 0,
		renewalToGrace: 0,
		renewedFromCredit: 0,
		renewedByCard: 0,
		cardChargesPending: 0,
		graceToUnpublished: 0,
		dunningDispatched: 0,
		featuringRenewed: 0,
		featuringLapsed: 0,
		topUpReminders: 0,
		attemptsResolved: 0,
		invoicesVoided: 0,
		authorizationRefundsSent: 0
	};
	const paused = getConfig('listing-billing.lapse_paused');
	const pause = await syncLapsePause(db, { paused, now, correlationId });
	result.pause = pause.action;
	result.graceRearmed = pause.rearmed;

	const context: TickContext = {
		db,
		adapters,
		now,
		correlationId,
		cardRailAvailable: railAvailability(adapters).rails.includes('card'),
		result
	};

	await resolveStaleAttempts(context);
	if (!paused) {
		await renewDueListings(context);
		await unpublishExpiredGrace(context);
		await renewDueFeaturing(context);
	}
	await dispatchDunning(context);
	await dispatchTopUpReminders(context);
	const voided = await voidStaleOpenInvoices(db, {
		activeBefore: addDaysUtc(now, -getConfig('listing-billing.eft_reference_validity_days'))
	});
	result.invoicesVoided = voided.length;
	if (adapters.paystack) {
		result.authorizationRefundsSent = await processDueAuthorizationRefunds(db, adapters.paystack, {
			now,
			correlationId
		});
	}
	return result;
}

async function planFor(
	context: TickContext,
	row: ListingRow,
	lineItem: InvoiceLineItem,
	cover: { endedCover: 'trial' | 'paid_period'; cancelAtPeriodEnd: boolean }
): Promise<RenewalPlan> {
	const providerProfileId = row.providerProfileId as ProviderProfileId;
	const open = await findOpenInvoice(context.db, providerProfileId, lineItem);
	return planRenewal({
		endedCover: cover.endedCover,
		creditBalanceCents: await getCreditBalance(context.db, providerProfileId),
		priceCents: open ? open.amountCents - open.amountPaidCents : priceFor(lineItem),
		renewalMode: renewalModeFor({
			hasCardAuthorization: Boolean(row.pspAuthorizationCode && row.pspCustomerEmail)
		}),
		cardRailAvailable: context.cardRailAvailable,
		hasPendingCardCharge: Boolean(open?.rail === 'card' && open.pspInvoiceRef),
		cancelAtPeriodEnd: cover.cancelAtPeriodEnd
	});
}

/** Charges the card or spends credit; returns the progress, or null when nothing settled yet. */
async function payByPlan(
	context: TickContext,
	providerProfileId: ProviderProfileId,
	lineItem: InvoiceLineItem,
	plan: RenewalPlan
): Promise<PaymentProgress | 'pending' | null> {
	if (plan.action === 'pay_from_credit') {
		const { settled } = await openInvoiceAfterCredit(context.db, {
			providerProfileId,
			lineItem,
			now: context.now,
			correlationId: context.correlationId
		});
		return settled;
	}
	if (plan.action === 'await_pending_charge') return 'pending';
	if (plan.action !== 'charge_card' || !context.adapters.paystack) return null;
	const charged = await chargeSavedCard(context.db, context.adapters.paystack, {
		providerProfileId,
		lineItem,
		now: context.now,
		correlationId: context.correlationId
	});
	if (charged.ok) return charged.value;
	log('warn', 'renewal card charge could not start', {
		providerProfileId,
		lineItem,
		error: charged.error.kind
	});
	return 'pending';
}

async function renewDueListings(context: TickContext): Promise<void> {
	const { db, now, result } = context;
	const due = await db
		.select()
		.from(listings)
		.where(
			or(
				and(eq(listings.state, 'free_listed'), lt(listings.trialEndsAt, now)),
				and(eq(listings.state, 'paid_listed'), lt(listings.currentPeriodEndsAt, now))
			)
		);
	for (const row of due) {
		const providerProfileId = row.providerProfileId as ProviderProfileId;
		const endedCover = row.state === 'free_listed' ? 'trial' : 'paid_period';
		const plan = await planFor(context, row, 'listing', {
			endedCover,
			cancelAtPeriodEnd: row.cancelAtPeriodEnd
		});
		if (plan.action === 'lapse') {
			const graced = await db.transaction((tx) =>
				enterGrace(tx, {
					providerProfileId,
					from: row.state as 'free_listed' | 'paid_listed',
					reason: plan.graceReason,
					now,
					correlationId: context.correlationId
				})
			);
			if (graced.applied) countGrace(result, endedCover);
			continue;
		}
		const progress = await payByPlan(context, providerProfileId, 'listing', plan);
		if (progress === 'pending' || progress?.outcome === 'pending') {
			result.cardChargesPending += 1;
		} else if (progress?.outcome === 'paid') {
			if (plan.action === 'pay_from_credit') result.renewedFromCredit += 1;
			else result.renewedByCard += 1;
		} else if (progress?.outcome === 'declined') {
			countGrace(result, endedCover);
		}
	}
}

function countGrace(result: BillingLifecycleTickResult, endedCover: 'trial' | 'paid_period'): void {
	if (endedCover === 'trial') result.trialToGrace += 1;
	else result.renewalToGrace += 1;
}

async function unpublishExpiredGrace(context: TickContext): Promise<void> {
	const expired = await context.db
		.select({ providerProfileId: listings.providerProfileId })
		.from(listings)
		.where(and(eq(listings.state, 'grace'), lt(listings.graceEndsAt, context.now)));
	for (const row of expired) {
		const providerProfileId = row.providerProfileId as ProviderProfileId;
		const paidFromCredit = await context.db.transaction((tx) =>
			settleOverdueListingFromCredit(tx, {
				providerProfileId,
				now: context.now,
				correlationId: context.correlationId
			})
		);
		if (paidFromCredit) {
			context.result.renewedFromCredit += 1;
			continue;
		}
		const lapsed = await context.db.transaction((tx) =>
			unpublishAfterGrace(tx, {
				providerProfileId,
				now: context.now,
				correlationId: context.correlationId
			})
		);
		if (lapsed.applied) context.result.graceToUnpublished += 1;
	}
}

async function renewDueFeaturing(context: TickContext): Promise<void> {
	const { db, now, result } = context;
	const due = await db
		.select({ featuring: featuringAddons, listing: listings })
		.from(featuringAddons)
		.innerJoin(listings, eq(featuringAddons.providerProfileId, listings.providerProfileId))
		.where(and(eq(featuringAddons.state, 'active'), lt(featuringAddons.currentPeriodEndsAt, now)));
	for (const { featuring, listing } of due) {
		const providerProfileId = featuring.providerProfileId as ProviderProfileId;
		const plan = await planFor(context, listing, 'featuring', {
			endedCover: 'paid_period',
			cancelAtPeriodEnd: featuring.cancelAtPeriodEnd
		});
		if (plan.action === 'lapse') {
			const lapsed = await db.transaction((tx) =>
				forceLapseFeaturing(tx, {
					providerProfileId,
					now,
					correlationId: context.correlationId,
					reason: featuring.cancelAtPeriodEnd ? 'cancelled' : 'not_renewed'
				})
			);
			if (lapsed.applied) result.featuringLapsed += 1;
			continue;
		}
		const progress = await payByPlan(context, providerProfileId, 'featuring', plan);
		if (progress !== 'pending' && progress?.outcome === 'paid') result.featuringRenewed += 1;
		else if (progress !== 'pending' && progress?.outcome === 'declined')
			result.featuringLapsed += 1;
	}
}

async function dispatchDunning(context: TickContext): Promise<void> {
	const { db, now } = context;
	const gracePeriodDays = getConfig('listing-billing.grace_period_days');
	const offsets = getConfig('listing-billing.dunning_offset_days');
	const inGrace = await db.select().from(listings).where(eq(listings.state, 'grace'));
	for (const row of inGrace) {
		if (!row.graceEndsAt) continue;
		const day = dayInGrace(row.graceEndsAt, gracePeriodDays, now);
		if (!offsets.includes(day)) continue;
		const inserted = await db
			.insert(dunningDispatches)
			.values({
				providerProfileId: row.providerProfileId,
				graceEndsAt: row.graceEndsAt,
				dayInGrace: day,
				dispatchedAt: now
			})
			.onConflictDoNothing()
			.returning({ providerProfileId: dunningDispatches.providerProfileId });
		if (inserted.length === 0) continue;
		context.result.dunningDispatched += 1;
		await dispatchGraceDunningReminder(db, {
			providerProfileId: row.providerProfileId as ProviderProfileId,
			graceEndsAt: row.graceEndsAt,
			dayInGrace: day,
			renewalMode: renewalModeFor({
				hasCardAuthorization:
					Boolean(row.pspAuthorizationCode && row.pspCustomerEmail) && context.cardRailAvailable
			}),
			correlationId: context.correlationId,
			now
		});
	}
}

/**
 * Prepaid listings and featuring get one "top up" reminder per period (FR-MONET-10), unless
 * account credit already covers everything coming due. Card-mode items renew by themselves.
 */
async function dispatchTopUpReminders(context: TickContext): Promise<void> {
	const { db, now } = context;
	const horizon = addDaysUtc(now, getConfig('listing-billing.top_up_reminder_days'));
	const listingsDue = await db
		.select()
		.from(listings)
		.where(
			and(
				eq(listings.state, 'paid_listed'),
				eq(listings.cancelAtPeriodEnd, false),
				gt(listings.currentPeriodEndsAt, now),
				lte(listings.currentPeriodEndsAt, horizon)
			)
		);
	const featuringDue = await db
		.select({ featuring: featuringAddons, listing: listings })
		.from(featuringAddons)
		.innerJoin(listings, eq(featuringAddons.providerProfileId, listings.providerProfileId))
		.where(
			and(
				eq(featuringAddons.state, 'active'),
				eq(featuringAddons.cancelAtPeriodEnd, false),
				gt(featuringAddons.currentPeriodEndsAt, now),
				lte(featuringAddons.currentPeriodEndsAt, horizon)
			)
		);

	const byProvider = new Map<
		string,
		{ row: ListingRow; items: { lineItem: InvoiceLineItem; dueAt: Date }[] }
	>();
	for (const row of listingsDue) {
		byProvider.set(row.providerProfileId, {
			row,
			items: [{ lineItem: 'listing', dueAt: row.currentPeriodEndsAt! }]
		});
	}
	for (const { featuring, listing } of featuringDue) {
		const entry = byProvider.get(listing.providerProfileId) ?? { row: listing, items: [] };
		entry.items.push({ lineItem: 'featuring', dueAt: featuring.currentPeriodEndsAt! });
		byProvider.set(listing.providerProfileId, entry);
	}

	for (const [id, { row, items }] of byProvider) {
		const prepaid =
			renewalModeFor({
				hasCardAuthorization: Boolean(row.pspAuthorizationCode && row.pspCustomerEmail)
			}) === 'prepaid' || !context.cardRailAvailable;
		if (!prepaid) continue;
		const providerProfileId = id as ProviderProfileId;
		const required = items.reduce((sum, item) => sum + priceFor(item.lineItem), 0);
		if ((await getCreditBalance(db, providerProfileId)) >= required) continue;
		for (const item of items) {
			const sent = await db.transaction(async (tx) => {
				const inserted = await tx
					.insert(topUpReminders)
					.values({
						providerProfileId,
						lineItem: item.lineItem,
						dueAt: item.dueAt,
						dispatchedAt: now
					})
					.onConflictDoNothing()
					.returning({ dueAt: topUpReminders.dueAt });
				if (inserted.length === 0) return false;
				await publish(
					tx,
					topUpDueSoonEvent(
						{ providerProfileId, lineItem: item.lineItem, dueAt: item.dueAt },
						context.correlationId,
						now
					)
				);
				return true;
			});
			if (sent) context.result.topUpReminders += 1;
		}
	}
}

/** Asks the PSP about attempts that never reported back — lost webhooks, abandoned checkouts. */
async function resolveStaleAttempts(context: TickContext): Promise<void> {
	const stale = await listStalePspAttempts(context.db, {
		startedBefore: new Date(context.now.getTime() - STALE_ATTEMPT_MS)
	});
	for (const invoice of stale) {
		const source = invoice.rail === 'open_banking' ? 'open_banking' : 'paystack';
		const provider =
			source === 'open_banking' ? context.adapters.openBanking : context.adapters.paystack;
		if (!provider || !invoice.pspInvoiceRef) continue;
		const status = await provider.verifyTransaction(invoice.pspInvoiceRef);
		if (!status.ok) continue;
		const settlement = await settlePspTransaction(context.db, {
			source,
			transaction: status.value,
			now: context.now,
			correlationId: context.correlationId
		});
		if (settlement.status !== 'still_pending') context.result.attemptsResolved += 1;
	}
}
