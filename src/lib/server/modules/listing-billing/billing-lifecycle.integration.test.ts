import { describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { withTestDatabase } from '../../db/test-harness';
import { providerProfiles } from '../provider-profile/infra/schema';
import { eq } from 'drizzle-orm';
import {
	adapters,
	countRows,
	invoicesOf,
	OWNER,
	ORIGIN,
	PROVIDER,
	readListing,
	SAVED_CARD,
	setListing,
	setupBillingDatabase
} from './billing.integration-support';
import { runBillingLifecycleTick } from './infra/daily-lifecycle-job';
import { getFakePaymentGateway } from './infra/fake-payment-gateway';
import { processPaystackWebhook } from './infra/webhook-handler';
import { parsePaystackWebhookBody } from './infra/webhook-signature';
import { startTopUpForOwner } from './index';

describe('US-BILL-04 lapse lifecycle integration', () => {
	it('TC-BILL-04f: daily job moves an expired free period to grace from stored timestamps', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'free_listed',
				trialEndsAt: new Date('2026-08-20T00:00:00.000Z')
			});

			const tick = await runBillingLifecycleTick(
				db,
				new Date('2026-09-01T00:00:00.000Z'),
				'corr-bill-04f',
				adapters()
			);
			expect(tick.trialToGrace).toBe(1);

			const row = await readListing(db);
			expect(row.state).toBe('grace');
			expect(row.graceEndsAt?.toISOString()).toBe('2026-09-08T00:00:00.000Z');
			const graceEvents = await countRows(
				db,
				sql`select count(*)::int as count from shared.outbox
					where event_name = 'GraceEntered' and payload->>'reason' = 'trial_ended'`
			);
			expect(graceEvents).toBe(1);

			const again = await runBillingLifecycleTick(
				db,
				new Date('2026-09-01T01:00:00.000Z'),
				'corr-bill-04f-rerun',
				adapters()
			);
			expect(again.trialToGrace).toBe(0);
		});
	});

	it('TC-BILL-04b: grace expiry unpublishes while retaining profile data', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, { state: 'grace', graceEndsAt: new Date('2026-09-01T00:00:00.000Z') });

			const tick = await runBillingLifecycleTick(
				db,
				new Date('2026-09-02T00:00:00.000Z'),
				'corr-bill-04b',
				adapters()
			);
			expect(tick.graceToUnpublished).toBe(1);
			expect((await readListing(db)).state).toBe('unpublished');

			const profile = await db
				.select()
				.from(providerProfiles)
				.where(eq(providerProfiles.id, PROVIDER))
				.limit(1);
			expect(profile[0]?.intro).toBeTruthy();
		});
	});

	it('TC-BILL-04c: paying with the saved card while unpublished republishes at once', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, { state: 'unpublished', ...SAVED_CARD });

			const now = new Date();
			const step = await startTopUpForOwner(db, adapters(), OWNER, {
				lineItem: 'listing',
				rail: 'card',
				appOrigin: ORIGIN,
				now,
				correlationId: 'corr-bill-04c'
			});
			expect(step).toMatchObject({
				ok: true,
				value: { kind: 'settled', progress: { outcome: 'paid' } }
			});

			const listing = await readListing(db);
			expect(listing.state).toBe('paid_listed');
			expect(listing.currentPeriodEndsAt!.getTime()).toBeGreaterThan(now.getTime());
			const activated = await countRows(
				db,
				sql`select count(*)::int as count from shared.outbox where event_name = 'SubscriptionActivated'`
			);
			expect(activated).toBe(1);
			const [invoice] = await invoicesOf(db);
			expect(invoice).toMatchObject({
				status: 'paid',
				rail: 'card',
				amountCents: 9900,
				amountPaidCents: 9900
			});
		});
	});

	it('TC-BILL-04d: replaying the success webhook for a charge changes nothing', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'grace',
				graceEndsAt: new Date('2026-09-20T00:00:00.000Z'),
				...SAVED_CARD
			});

			const paid = await startTopUpForOwner(db, adapters(), OWNER, {
				lineItem: 'listing',
				rail: 'card',
				appOrigin: ORIGIN,
				now: new Date(),
				correlationId: 'corr-bill-04d'
			});
			expect(paid.ok).toBe(true);
			const [invoice] = await invoicesOf(db);
			const reference = invoice!.pspInvoiceRef!;
			const webhook = getFakePaymentGateway(ORIGIN).buildWebhook(reference);
			const event = parsePaystackWebhookBody(webhook!.body)!;

			const transitionsBefore = await countRows(
				db,
				sql`select count(*)::int as count from shared.audit_log
					where action = 'listing-billing.state_transition' and target_id = ${PROVIDER}`
			);
			for (const attempt of ['first', 'second']) {
				const result = await processPaystackWebhook(
					db,
					event,
					`corr-replay-${attempt}`,
					new Date()
				);
				expect(result).toEqual({ status: 'processed', settlement: 'duplicate' });
			}
			const transitionsAfter = await countRows(
				db,
				sql`select count(*)::int as count from shared.audit_log
					where action = 'listing-billing.state_transition' and target_id = ${PROVIDER}`
			);
			expect(transitionsAfter).toBe(transitionsBefore);
			expect(await invoicesOf(db)).toHaveLength(1);
			const succeeded = await countRows(
				db,
				sql`select count(*)::int as count from shared.outbox where event_name = 'PaymentSucceeded'`
			);
			expect(succeeded).toBe(1);
		});
	});

	it('TC-BILL-04c-race: a late success for an unpublished listing still republishes', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'grace',
				graceEndsAt: new Date('2026-09-01T00:00:00.000Z'),
				...SAVED_CARD
			});
			getFakePaymentGateway(ORIGIN).armNextCharge('timeout_charged');
			const pending = await startTopUpForOwner(db, adapters(), OWNER, {
				lineItem: 'listing',
				rail: 'card',
				appOrigin: ORIGIN,
				now: new Date('2026-08-31T00:00:00.000Z'),
				correlationId: 'corr-race-pay'
			});
			expect(pending).toMatchObject({ ok: true, value: { progress: { outcome: 'pending' } } });
			await setListing(db, { state: 'unpublished' });

			await runBillingLifecycleTick(
				db,
				new Date('2026-09-02T00:00:00.000Z'),
				'corr-race-tick',
				adapters()
			);
			const listing = await readListing(db);
			expect(listing.state).toBe('paid_listed');
			const activated = await countRows(
				db,
				sql`select count(*)::int as count from shared.outbox where event_name = 'SubscriptionActivated'`
			);
			expect(activated).toBe(1);
		});
	});
});
