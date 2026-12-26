import { describe, expect, it } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import { withTestDatabase } from '../../db/test-harness';
import { searchProjection } from '../discovery-search/infra/schema';
import {
	adapters,
	invoicesOf,
	NO_CARD,
	ORIGIN,
	OWNER,
	PROVIDER,
	SAVED_CARD,
	setConfig,
	setListing,
	setupBillingDatabase,
	TEST_FEATURING_PRICE_CENTS
} from './billing.integration-support';
import {
	cancelFeaturingRenewalForOwner,
	getSelfServeBillingForOwner,
	purchaseFeaturingForOwner,
	runBillingLifecycleTick,
	startTopUpForOwner
} from './index';
import { enterGrace } from './infra/billing-transitions';
import { dispatchUndispatchedBillingSubscribers } from './infra/dev-dispatch';
import { getFakePaymentGateway } from './infra/fake-payment-gateway';
import { getActiveFeaturing } from './infra/featuring-read';
import { featuringAddons } from './infra/schema';

const NOW = new Date('2026-09-01T00:00:00.000Z');

function buyFeaturing(db: Parameters<typeof purchaseFeaturingForOwner>[0], correlationId: string) {
	return purchaseFeaturingForOwner(db, adapters(), OWNER, {
		rail: 'card',
		appOrigin: ORIGIN,
		now: NOW,
		correlationId
	});
}

async function insertFeaturing(
	db: Parameters<typeof purchaseFeaturingForOwner>[0],
	input: { endsAt: Date; cancelAtPeriodEnd: boolean }
) {
	await db.insert(featuringAddons).values({
		id: crypto.randomUUID(),
		providerProfileId: PROVIDER,
		state: 'active',
		currentPeriodEndsAt: input.endsAt,
		cancelAtPeriodEnd: input.cancelAtPeriodEnd,
		createdAt: input.endsAt,
		updatedAt: input.endsAt
	});
}

describe('US-BILL-05 buy fair featuring integration', () => {
	it('TC-BILL-05a: featuring is refused while the listing is not active', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, { state: 'unpublished', ...SAVED_CARD });

			const blocked = await buyFeaturing(db, 'corr-bill-05a');
			expect(blocked).toMatchObject({ ok: false, error: { kind: 'precondition_failed' } });
			expect(await invoicesOf(db)).toHaveLength(0);
		});
	});

	it('TC-BILL-05b: a listing lapse force-lapses featuring in the same transaction', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'paid_listed',
				currentPeriodEndsAt: new Date('2026-08-31T00:00:00.000Z'),
				...SAVED_CARD
			});

			const purchase = await buyFeaturing(db, 'corr-bill-05b-purchase');
			expect(purchase).toMatchObject({
				ok: true,
				value: { kind: 'settled', progress: { outcome: 'paid' } }
			});
			await dispatchUndispatchedBillingSubscribers(db);
			expect(await getActiveFeaturing(db, PROVIDER)).not.toBeNull();
			const before = await db
				.select({ isFeatured: searchProjection.isFeatured })
				.from(searchProjection)
				.where(eq(searchProjection.providerProfileId, PROVIDER));
			expect(before[0]?.isFeatured).toBe(true);

			await db.transaction((tx) =>
				enterGrace(tx, {
					providerProfileId: PROVIDER,
					from: 'paid_listed',
					reason: 'payment_failed',
					now: NOW,
					correlationId: 'corr-bill-05b-grace'
				})
			);
			await dispatchUndispatchedBillingSubscribers(db);

			const lapsed = await db
				.select()
				.from(featuringAddons)
				.where(
					and(eq(featuringAddons.providerProfileId, PROVIDER), eq(featuringAddons.state, 'lapsed'))
				);
			expect(lapsed.length).toBe(1);
			expect(await getActiveFeaturing(db, PROVIDER)).toBeNull();
			const after = await db
				.select({ isFeatured: searchProjection.isFeatured })
				.from(searchProjection)
				.where(eq(searchProjection.providerProfileId, PROVIDER));
			expect(after[0]?.isFeatured).toBe(false);
		});
	});

	it('TC-BILL-05c: without a card, featuring needs another enabled way to pay', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'paid_listed',
				currentPeriodEndsAt: new Date('2026-10-01T00:00:00.000Z'),
				...NO_CARD,
				pspCustomerRef: 'CUS_test'
			});

			setConfig('listing-billing.enabled_rails', ['card']);
			const cardOnly = await getSelfServeBillingForOwner(db, OWNER);
			expect(cardOnly?.paymentMethod.onFile).toBe(false);
			expect(cardOnly?.featuring.canPurchase).toBe(false);

			setConfig('listing-billing.enabled_rails', ['card', 'paystack_eft']);
			const withEft = await getSelfServeBillingForOwner(db, OWNER);
			expect(withEft?.featuring.canPurchase).toBe(true);
			expect(withEft?.payment.rails.map((rail) => rail.id)).toEqual(['paystack_eft']);
		});
	});

	it('TC-BILL-05d: a second "add featuring" is refused before anything is charged', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'paid_listed',
				currentPeriodEndsAt: new Date('2026-10-01T00:00:00.000Z'),
				...SAVED_CARD
			});
			expect((await buyFeaturing(db, 'corr-bill-05d-first')).ok).toBe(true);

			const duplicate = await buyFeaturing(db, 'corr-bill-05d-second');
			expect(duplicate).toMatchObject({ ok: false, error: { kind: 'conflict' } });
			expect(
				(await invoicesOf(db)).filter((invoice) => invoice.lineItem === 'featuring')
			).toHaveLength(1);
		});
	});

	it('TC-BILL-03b: cancelling featuring renewal keeps the boost until period end', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			const periodEnd = new Date('2026-10-15T00:00:00.000Z');
			await insertFeaturing(db, { endsAt: periodEnd, cancelAtPeriodEnd: false });

			expect((await cancelFeaturingRenewalForOwner(db, OWNER, new Date())).ok).toBe(true);
			const row = await getActiveFeaturing(db, PROVIDER);
			expect(row?.cancelAtPeriodEnd).toBe(true);
			expect(row?.currentPeriodEndsAt).toBe(periodEnd.toISOString());
		});
	});

	it('daily job lapses cancelled featuring at period end without charging', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, SAVED_CARD);
			await insertFeaturing(db, {
				endsAt: new Date('2026-08-01T00:00:00.000Z'),
				cancelAtPeriodEnd: true
			});

			const tick = await runBillingLifecycleTick(
				db,
				new Date('2026-09-05T00:00:00.000Z'),
				'corr-feat-lapse',
				adapters()
			);
			expect(tick.featuringLapsed).toBe(1);
			expect(tick.featuringRenewed).toBe(0);
			expect(await getActiveFeaturing(db, PROVIDER)).toBeNull();
			expect(await invoicesOf(db)).toHaveLength(0);
		});
	});

	it('card-mode featuring renews by charging; a decline lapses only featuring', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'paid_listed',
				currentPeriodEndsAt: new Date('2026-12-01T00:00:00.000Z'),
				...SAVED_CARD
			});
			await insertFeaturing(db, {
				endsAt: new Date('2026-09-01T00:00:00.000Z'),
				cancelAtPeriodEnd: false
			});

			const renewed = await runBillingLifecycleTick(
				db,
				new Date('2026-09-02T00:00:00.000Z'),
				'corr-feat-renew',
				adapters()
			);
			expect(renewed.featuringRenewed).toBe(1);
			expect((await getActiveFeaturing(db, PROVIDER))?.currentPeriodEndsAt).toBe(
				'2026-10-02T00:00:00.000Z'
			);

			getFakePaymentGateway(ORIGIN).armNextCharge('failed');
			const declined = await runBillingLifecycleTick(
				db,
				new Date('2026-10-03T00:00:00.000Z'),
				'corr-feat-decline',
				adapters()
			);
			expect(declined.featuringLapsed).toBe(1);
			expect(await getActiveFeaturing(db, PROVIDER)).toBeNull();
			const listing = await getSelfServeBillingForOwner(db, OWNER);
			expect(listing?.state).toBe('paid_listed');
		});
	});

	it('prepaid featuring lapses as not renewed, then can be bought again on a non-card rail', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'paid_listed',
				currentPeriodEndsAt: new Date('2026-12-01T00:00:00.000Z'),
				...NO_CARD
			});
			setConfig('listing-billing.enabled_rails', ['manual_eft', 'voucher']);
			setConfig('listing-billing.voucher_issuers', ['1voucher']);
			const endsAt = new Date('2026-09-20T00:00:00.000Z');
			await insertFeaturing(db, { endsAt, cancelAtPeriodEnd: false });

			const lapse = await runBillingLifecycleTick(
				db,
				new Date('2026-09-21T00:00:00.000Z'),
				'corr-feat-prepaid',
				adapters()
			);
			expect(lapse.featuringLapsed).toBe(1);
			const reasons = (await db.execute(
				sql`select payload->>'reason' as reason from shared.outbox where event_name = 'FeaturingLapsed'`
			)) as unknown as Array<{ reason: string }>;
			expect(reasons.map((row) => row.reason)).toEqual(['not_renewed']);

			const step = await startTopUpForOwner(db, adapters(), OWNER, {
				lineItem: 'featuring',
				rail: 'voucher',
				appOrigin: ORIGIN,
				now: NOW,
				correlationId: 'corr-feat-voucher'
			});
			expect(step).toMatchObject({
				ok: true,
				value: { kind: 'voucher_form', amountDueCents: TEST_FEATURING_PRICE_CENTS }
			});
		});
	});
});
