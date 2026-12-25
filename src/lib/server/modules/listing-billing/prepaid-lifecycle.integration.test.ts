import { describe, expect, it } from 'vitest';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { withTestDatabase } from '../../db/test-harness';
import {
	adapters,
	countRows,
	creditOf,
	NO_CARD,
	ORIGIN,
	OWNER,
	PROVIDER,
	readListing,
	SAVED_CARD,
	setConfig,
	setListing,
	setupBillingDatabase
} from './billing.integration-support';
import { runBillingLifecycleTick, startTopUpForOwner } from './index';
import { appendCreditEntry } from './infra/credit-ledger';
import { getFakePaymentGateway } from './infra/fake-payment-gateway';

type Db = Parameters<typeof runBillingLifecycleTick>[0];

function tick(db: Db, iso: string) {
	return runBillingLifecycleTick(db, new Date(iso), `corr-${iso}`, adapters());
}

async function giveCredit(db: Db, amountCents: number) {
	await db.transaction((tx) =>
		appendCreditEntry(tx, {
			providerProfileId: PROVIDER,
			amountCents,
			reason: 'overpayment',
			sourceRef: `test:${crypto.randomUUID()}`,
			now: new Date(),
			correlationId: 'corr-credit'
		})
	);
}

async function outboxReasons(db: Db, eventName: string): Promise<string[]> {
	const rows = (await db.execute(
		sql`select payload->>'reason' as reason from shared.outbox where event_name = ${eventName} order by occurred_at`
	)) as unknown as Array<{ reason: string }>;
	return rows.map((row) => row.reason);
}

describe('FR-MONET-10/11 prepaid lifecycle', () => {
	it('TC-BILL-06k: credit pays the renewal before grace; short credit means "top up" grace', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'paid_listed',
				currentPeriodEndsAt: new Date('2026-12-01T00:00:00.000Z'),
				...NO_CARD
			});
			await giveCredit(db, 12000);

			const renewed = await tick(db, '2026-12-01T01:00:00.000Z');
			expect(renewed.renewedFromCredit).toBe(1);
			expect((await readListing(db)).currentPeriodEndsAt?.toISOString()).toBe(
				'2027-01-01T01:00:00.000Z'
			);
			expect(await creditOf(db)).toBe(2100);

			const lapsed = await tick(db, '2027-01-02T00:00:00.000Z');
			expect(lapsed.renewalToGrace).toBe(1);
			expect((await readListing(db)).state).toBe('grace');
			expect(await outboxReasons(db, 'GraceEntered')).toEqual(['top_up_due']);
			expect(await creditOf(db)).toBe(2100);
		});
	});

	it('TC-BILL-06j: one top-up reminder per period, skipped when credit covers it', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'paid_listed',
				currentPeriodEndsAt: new Date('2026-12-10T00:00:00.000Z'),
				...NO_CARD
			});

			expect((await tick(db, '2026-12-05T00:00:00.000Z')).topUpReminders).toBe(0);
			expect((await tick(db, '2026-12-07T12:00:00.000Z')).topUpReminders).toBe(1);
			expect((await tick(db, '2026-12-08T12:00:00.000Z')).topUpReminders).toBe(0);
			const events = await countRows(
				db,
				sql`select count(*)::int as count from shared.outbox where event_name = 'TopUpDueSoon'`
			);
			expect(events).toBe(1);

			await setListing(db, { currentPeriodEndsAt: new Date('2027-01-10T00:00:00.000Z') });
			await giveCredit(db, 9900);
			expect((await tick(db, '2027-01-08T00:00:00.000Z')).topUpReminders).toBe(0);

			await setListing(db, {
				currentPeriodEndsAt: new Date('2027-02-10T00:00:00.000Z'),
				...SAVED_CARD
			});
			expect((await tick(db, '2027-02-08T00:00:00.000Z')).topUpReminders).toBe(0);
		});
	});

	it('TC-BILL-06m: paying early adds a month to the end of the current one', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'paid_listed',
				currentPeriodEndsAt: new Date('2026-12-11T00:00:00.000Z'),
				...SAVED_CARD
			});
			const paid = await startTopUpForOwner(db, adapters(), OWNER, {
				lineItem: 'listing',
				rail: 'card',
				appOrigin: ORIGIN,
				now: new Date('2026-12-01T00:00:00.000Z'),
				correlationId: 'corr-early'
			});
			expect(paid).toMatchObject({ ok: true, value: { progress: { outcome: 'paid' } } });
			expect((await readListing(db)).currentPeriodEndsAt?.toISOString()).toBe(
				'2027-01-11T00:00:00.000Z'
			);
		});
	});

	it('trial ends with a saved card: charged, and a later decline starts "payment failed" grace', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'free_listed',
				trialEndsAt: new Date('2026-12-01T00:00:00.000Z'),
				...SAVED_CARD
			});

			const charged = await tick(db, '2026-12-01T00:30:00.000Z');
			expect(charged.renewedByCard).toBe(1);
			expect((await readListing(db)).state).toBe('paid_listed');

			getFakePaymentGateway(ORIGIN).armNextCharge('failed');
			const declined = await tick(db, '2027-01-02T00:00:00.000Z');
			expect(declined.renewalToGrace).toBe(1);
			expect((await readListing(db)).state).toBe('grace');
			expect(await outboxReasons(db, 'GraceEntered')).toEqual(['payment_failed']);
			const failed = await countRows(
				db,
				sql`select count(*)::int as count from listing_billing.invoice where status = 'failed'`
			);
			expect(failed).toBe(1);
		});
	});

	it('a lost charge answer is checked with Paystack before the card is ever charged again', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'paid_listed',
				currentPeriodEndsAt: new Date('2026-12-01T00:00:00.000Z'),
				...SAVED_CARD
			});
			const fake = getFakePaymentGateway(ORIGIN);

			fake.armNextCharge('timeout_not_charged');
			expect((await tick(db, '2026-12-01T01:00:00.000Z')).cardChargesPending).toBe(1);
			expect((await tick(db, '2026-12-01T01:05:00.000Z')).cardChargesPending).toBe(1);

			const resolved = await tick(db, '2026-12-01T01:30:00.000Z');
			expect(resolved.attemptsResolved).toBe(1);
			expect(resolved.renewedByCard).toBe(1);
			expect((await readListing(db)).state).toBe('paid_listed');
			const charges = await countRows(
				db,
				sql`select count(*)::int as count from listing_billing.invoice where status = 'paid'`
			);
			expect(charges).toBe(1);
		});
	});

	it('TC-BILL-06n: a card-mode listing renews as prepaid when the card rail is switched off', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			setConfig('listing-billing.enabled_rails', ['paystack_eft']);
			await setListing(db, {
				state: 'paid_listed',
				currentPeriodEndsAt: new Date('2026-12-01T00:00:00.000Z'),
				...SAVED_CARD
			});
			const result = await tick(db, '2026-12-01T01:00:00.000Z');
			expect(result.renewalToGrace).toBe(1);
			expect(result.renewedByCard).toBe(0);
			expect(await outboxReasons(db, 'GraceEntered')).toEqual(['top_up_due']);
		});
	});

	it('cancelled renewal lapses without charging or spending credit', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'paid_listed',
				currentPeriodEndsAt: new Date('2026-12-01T00:00:00.000Z'),
				cancelAtPeriodEnd: true,
				...SAVED_CARD
			});
			await giveCredit(db, 50000);
			const result = await tick(db, '2026-12-01T01:00:00.000Z');
			expect(result.renewalToGrace).toBe(1);
			expect(await outboxReasons(db, 'GraceEntered')).toEqual(['renewal_cancelled']);
			expect(await creditOf(db)).toBe(50000);
		});
	});
});

describe('FR-MONET-12 billing holiday (US-BILL-07)', () => {
	it('TC-BILL-07a-c: pause stops lapse but not payments; ending it re-arms a full grace once', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'grace',
				graceEndsAt: new Date('2026-12-02T00:00:00.000Z'),
				...NO_CARD
			});

			setConfig('listing-billing.lapse_paused', true);
			const paused = await tick(db, '2026-12-10T00:00:00.000Z');
			expect(paused.pause).toBe('open');
			expect(paused.graceToUnpublished).toBe(0);
			expect((await readListing(db)).state).toBe('grace');
			expect((await tick(db, '2026-12-11T00:00:00.000Z')).pause).toBe('none');

			setConfig('listing-billing.lapse_paused', false);
			const resumed = await tick(db, '2026-12-20T00:00:00.000Z');
			expect(resumed).toMatchObject({ pause: 'close', graceRearmed: 1, graceToUnpublished: 0 });
			expect((await readListing(db)).graceEndsAt?.toISOString()).toBe('2026-12-27T00:00:00.000Z');
			expect(await outboxReasons(db, 'GraceEntered')).toEqual(['holiday_ended']);
			expect((await tick(db, '2026-12-20T01:00:00.000Z')).graceRearmed).toBe(0);

			const audits = await countRows(
				db,
				sql`select count(*)::int as count from shared.audit_log where action in
					('listing-billing.lapse_pause_started', 'listing-billing.lapse_pause_ended')`
			);
			expect(audits).toBe(2);

			expect((await tick(db, '2026-12-28T00:00:00.000Z')).graceToUnpublished).toBe(1);
		});
	});

	it('TC-BILL-07a: a renewal that falls due during the pause is not lapsed until it ends', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			setConfig('listing-billing.lapse_paused', true);
			await setListing(db, {
				state: 'paid_listed',
				currentPeriodEndsAt: new Date('2026-12-01T00:00:00.000Z'),
				...NO_CARD
			});
			expect((await tick(db, '2026-12-05T00:00:00.000Z')).renewalToGrace).toBe(0);
			expect((await readListing(db)).state).toBe('paid_listed');

			setConfig('listing-billing.lapse_paused', false);
			const after = await tick(db, '2026-12-09T00:00:00.000Z');
			expect(after.renewalToGrace).toBe(1);
			expect((await readListing(db)).graceEndsAt?.toISOString()).toBe('2026-12-16T00:00:00.000Z');
		});
	});
});

describe('dunning per grace period', () => {
	it('reminds again on the same grace day of a later grace period', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'grace',
				graceEndsAt: new Date('2026-12-08T00:00:00.000Z'),
				...NO_CARD
			});
			expect((await tick(db, '2026-12-01T06:00:00.000Z')).dunningDispatched).toBe(1);
			expect((await tick(db, '2026-12-01T07:00:00.000Z')).dunningDispatched).toBe(0);

			await setListing(db, { state: 'grace', graceEndsAt: new Date('2027-02-08T00:00:00.000Z') });
			expect((await tick(db, '2027-02-01T06:00:00.000Z')).dunningDispatched).toBe(1);
		});
	});
});

describe('migration 0017', () => {
	it('is idempotent: every migration file can run again on a migrated database', async () => {
		await withTestDatabase(async (db) => {
			const dir = path.resolve('drizzle/migrations');
			for (const file of (await readdir(dir)).filter((name) => name.endsWith('.sql')).sort()) {
				await db.$client.unsafe(await readFile(path.join(dir, file), 'utf8'));
			}
			const legacy = await countRows(
				db,
				sql`select count(*)::int as count from information_schema.tables
					where table_schema = 'listing_billing' and table_name = 'processed_webhooks'`
			);
			expect(legacy).toBe(0);
			const configRows = await countRows(
				db,
				sql`select count(*)::int as count from platform_configuration.config
					where key like 'listing-billing.%' and (key like '%rail%' or key like '%eft%' or key = 'listing-billing.lapse_paused')`
			);
			expect(configRows).toBe(8);
			const pk = (await db.execute(sql`
				select array_length(conkey, 1) as columns from pg_constraint
				where conname = 'dunning_dispatches_pkey'`)) as unknown as Array<{ columns: number }>;
			expect(pk[0]?.columns).toBe(3);
		});
	});
});
