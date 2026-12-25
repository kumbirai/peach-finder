import { describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { withTestDatabase } from '../../db/test-harness';
import {
	adapters,
	countRows,
	invoicesOf,
	ORIGIN,
	OWNER,
	PROVIDER,
	readListing,
	SAVED_CARD,
	setListing,
	setupBillingDatabase
} from './billing.integration-support';
import {
	completePaymentMethodForOwner,
	importStatement,
	ingestBankFeed,
	initializePaymentMethodForOwner,
	listStatementLines,
	runBillingLifecycleTick,
	startTopUpForOwner
} from './index';
import { queueAuthorizationRefund } from './infra/authorization-refunds';
import { getFakePaymentGateway } from './infra/fake-payment-gateway';
import { cardAuthorizationRefunds } from './infra/schema';
import { processPaystackWebhook } from './infra/webhook-handler';
import { parsePaystackWebhookBody } from './infra/webhook-signature';
import { asId } from '../../shared/ids';

type Db = Parameters<typeof runBillingLifecycleTick>[0];

const ADMIN = { id: asId<'UserId'>('01900000-0000-7000-8000-000000000097') };

function tick(db: Db, at: Date) {
	return runBillingLifecycleTick(db, at, `corr-${at.toISOString()}`, adapters());
}

async function saveCard(db: Db): Promise<string> {
	const fake = getFakePaymentGateway(ORIGIN);
	const init = await initializePaymentMethodForOwner(db, OWNER, fake, {
		callbackUrl: `${ORIGIN}/provider/billing/payment-method/complete`,
		body: {}
	});
	if (!init.ok) throw new Error('could not start card capture');
	fake.markCompleted(init.value.reference);
	const saved = await completePaymentMethodForOwner(
		db,
		OWNER,
		fake,
		init.value.reference,
		new Date()
	);
	if (!saved.ok) throw new Error('could not save card');
	return init.value.reference;
}

async function refundRow(db: Db) {
	const rows = await db.select().from(cardAuthorizationRefunds);
	expect(rows).toHaveLength(1);
	return rows[0]!;
}

async function deliverRefundWebhook(
	db: Db,
	input: {
		transactionReference: string;
		refundReference: string;
		amountCents: number;
		status: 'processed' | 'failed';
	}
) {
	const webhook = getFakePaymentGateway(ORIGIN).buildRefundWebhook(input);
	const event = parsePaystackWebhookBody(webhook.body);
	if (!event) throw new Error('refund webhook did not parse');
	return processPaystackWebhook(db, event, 'corr-refund-webhook', new Date());
}

describe('billing LLD §13.8 card-authorization refund', () => {
	it('queues the R1 refund when a card is saved, sends it once, and closes it on the webhook', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			const reference = await saveCard(db);
			const queued = await refundRow(db);
			expect(queued).toMatchObject({
				transactionReference: reference,
				amountCents: 100,
				status: 'pending',
				attempts: 0
			});

			await queueAuthorizationRefund(db, {
				providerProfileId: PROVIDER,
				transactionReference: reference,
				amountCents: 100,
				now: new Date()
			});
			expect((await refundRow(db)).id).toBe(queued.id);

			const sent = await tick(db, new Date());
			expect(sent.authorizationRefundsSent).toBe(1);
			const requested = await db
				.select()
				.from(cardAuthorizationRefunds)
				.where(eq(cardAuthorizationRefunds.transactionReference, reference));
			expect(requested[0]).toMatchObject({ status: 'requested', attempts: 1 });

			const closed = await deliverRefundWebhook(db, {
				transactionReference: reference,
				refundReference: requested[0]!.refundReference,
				amountCents: 100,
				status: 'processed'
			});
			expect(closed).toEqual({ status: 'processed', refund: 'authorization_refund' });
			const done = await db
				.select()
				.from(cardAuthorizationRefunds)
				.where(eq(cardAuthorizationRefunds.transactionReference, reference));
			expect(done[0]?.status).toBe('processed');
			expect((await tick(db, new Date(Date.now() + 86_400_000))).authorizationRefundsSent).toBe(0);
		});
	});

	it('after a lost response it looks the refund up instead of refunding again', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await saveCard(db);
			const fake = getFakePaymentGateway(ORIGIN);
			fake.armNextRefund('timeout_accepted');
			const now = new Date();
			expect((await tick(db, now)).authorizationRefundsSent).toBe(0);
			const retrying = await refundRow(db);
			expect(retrying).toMatchObject({
				status: 'pending',
				attempts: 1,
				lastError: 'Paystack unreachable'
			});
			expect(retrying.nextAttemptAt.getTime()).toBe(now.getTime() + 5 * 60_000);

			expect((await tick(db, new Date(now.getTime() + 60_000))).authorizationRefundsSent).toBe(0);

			fake.armNextRefund('rejected');
			const later = new Date(now.getTime() + 6 * 60_000);
			expect((await tick(db, later)).authorizationRefundsSent).toBe(1);
			expect((await refundRow(db)).status).toBe('requested');
		});
	});

	it('marks a refused refund failed and audits it for an admin', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await saveCard(db);
			getFakePaymentGateway(ORIGIN).armNextRefund('rejected');
			await tick(db, new Date());
			expect(await refundRow(db)).toMatchObject({
				status: 'failed',
				lastError: 'Transaction has been fully reversed'
			});
			const audits = await countRows(
				db,
				sql`select count(*)::int as count from shared.audit_log
					where action = 'listing-billing.authorization_refund_failed'`
			);
			expect(audits).toBe(1);
		});
	});
});

describe('SR-INT-03 Paystack dashboard refunds on invoices', () => {
	it('records partial and full refunds once each, caps over-refunds, and never changes the listing', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'grace',
				graceEndsAt: new Date(Date.now() + 86_400_000),
				...SAVED_CARD
			});
			const paid = await startTopUpForOwner(db, adapters(), OWNER, {
				lineItem: 'listing',
				rail: 'card',
				appOrigin: ORIGIN,
				now: new Date(),
				correlationId: 'corr-pay'
			});
			expect(paid).toMatchObject({ ok: true, value: { progress: { outcome: 'paid' } } });
			const [invoice] = await invoicesOf(db);
			const transactionReference = invoice!.pspInvoiceRef!;

			const partial = {
				transactionReference,
				refundReference: 'RF_partial',
				amountCents: 4900,
				status: 'processed' as const
			};
			expect(await deliverRefundWebhook(db, partial)).toEqual({
				status: 'processed',
				refund: 'recorded'
			});
			expect(await deliverRefundWebhook(db, partial)).toEqual({
				status: 'processed',
				refund: 'duplicate'
			});
			expect((await invoicesOf(db))[0]).toMatchObject({ status: 'paid', refundedCents: 4900 });

			const rest = {
				transactionReference,
				refundReference: 'RF_rest',
				amountCents: 9000,
				status: 'processed' as const
			};
			expect(await deliverRefundWebhook(db, rest)).toEqual({
				status: 'processed',
				refund: 'recorded'
			});
			expect((await invoicesOf(db))[0]).toMatchObject({ status: 'refunded', refundedCents: 9900 });

			const extra = {
				transactionReference,
				refundReference: 'RF_extra',
				amountCents: 100,
				status: 'processed' as const
			};
			expect(await deliverRefundWebhook(db, extra)).toEqual({
				status: 'processed',
				refund: 'nothing_to_refund'
			});

			const failed = {
				transactionReference,
				refundReference: 'RF_failed',
				amountCents: 100,
				status: 'failed' as const
			};
			expect(await deliverRefundWebhook(db, failed)).toEqual({
				status: 'ignored',
				reason: 'refund_failed'
			});

			expect((await readListing(db)).state).toBe('paid_listed');
			const audits = await countRows(
				db,
				sql`select count(*)::int as count from shared.audit_log
					where action = 'listing-billing.refund_recorded' and metadata->>'method' = 'paystack'`
			);
			expect(audits).toBe(2);
		});
	});

	it('ignores refunds for transactions that are not ours', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			const result = await deliverRefundWebhook(db, {
				transactionReference: 'T123456789',
				refundReference: 'RF_foreign',
				amountCents: 100,
				status: 'processed'
			});
			expect(result).toEqual({ status: 'ignored', reason: 'unknown_reference' });
		});
	});
});

describe('FR-ADM-10 automated bank feed', () => {
	it('queues credits for an admin, skips debits, and de-duplicates against CSV imports by bank id', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			const lines = [
				{
					transactionId: 'TX-100',
					postedOn: '2026-12-02',
					amountCents: 9900,
					description: 'ACB CREDIT JORDAN'
				},
				{
					transactionId: 'TX-101',
					postedOn: '2026-12-02',
					amountCents: -500,
					description: 'BANK FEE'
				}
			];
			expect(
				await ingestBankFeed(db, { lines, now: new Date(), correlationId: 'corr-feed' })
			).toEqual({
				imported: 1,
				duplicates: 0,
				suggested: 0,
				unmatched: 1,
				skippedDebits: 1
			});
			expect(
				await ingestBankFeed(db, { lines, now: new Date(), correlationId: 'corr-feed-2' })
			).toMatchObject({
				imported: 0,
				duplicates: 1
			});

			const csv = [
				'Date,Description,Amount,Transaction ID',
				'2026-12-02,ACB CREDIT JORDAN,99.00,TX-100'
			].join('\n');
			const imported = await importStatement(db, {
				csv,
				admin: ADMIN,
				now: new Date(),
				correlationId: 'corr-csv'
			});
			expect(imported).toMatchObject({ ok: true, value: { imported: 0, duplicates: 1 } });

			const queue = await listStatementLines(db, { states: ['unmatched'], limit: 10 });
			expect(queue).toHaveLength(1);
			expect(queue[0]?.state).toBe('unmatched');
			const audits = await countRows(
				db,
				sql`select count(*)::int as count from shared.audit_log where action = 'listing-billing.bank_feed_received'`
			);
			expect(audits).toBe(2);
		});
	});
});
