import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { withTestDatabase } from '../../db/test-harness';
import {
	adapters,
	creditOf,
	enableAllRails,
	NO_CARD,
	ORIGIN,
	OWNER,
	PROVIDER,
	readListing,
	SAVED_CARD,
	setListing,
	setupBillingDatabase
} from './billing.integration-support';
import { recordInvoiceRefund, redeemVoucherForOwner, startTopUpForOwner } from './index';
import { enterGrace, unpublishAfterGrace } from './infra/billing-transitions';
import { appendCreditEntry } from './infra/credit-ledger';
import { getFakePaymentGateway } from './infra/fake-payment-gateway';
import { getFakeVoucherIssuer } from './infra/fake-voucher-issuers';
import { settleOverdueListingFromCredit } from './infra/record-payment';
import { invoices } from './infra/schema';
import { asId } from '../../shared/ids';

const ADMIN = { id: asId<'UserId'>('01900000-0000-7000-8000-000000000097') };
const NOW = new Date('2026-12-01T09:00:00.000Z');

describe('listing-billing regressions', () => {
	it('a declined early card payment leaves a still-covered listing paid', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'paid_listed',
				currentPeriodEndsAt: new Date('2026-12-20T00:00:00.000Z'),
				...SAVED_CARD
			});
			getFakePaymentGateway(ORIGIN).armNextCharge('failed');

			const declined = await startTopUpForOwner(db, adapters(), OWNER, {
				lineItem: 'listing',
				rail: 'card',
				appOrigin: ORIGIN,
				now: NOW,
				correlationId: 'corr-early-decline'
			});
			expect(declined).toMatchObject({ ok: true, value: { progress: { outcome: 'declined' } } });
			const listing = await readListing(db);
			expect(listing.state).toBe('paid_listed');
			expect(listing.currentPeriodEndsAt?.toISOString()).toBe('2026-12-20T00:00:00.000Z');
		});
	});

	it('does not enter grace when paid cover is still running', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'paid_listed',
				currentPeriodEndsAt: new Date('2026-12-20T00:00:00.000Z'),
				...SAVED_CARD
			});
			const result = await db.transaction((tx) =>
				enterGrace(tx, {
					providerProfileId: PROVIDER,
					from: 'paid_listed',
					reason: 'top_up_due',
					now: NOW,
					correlationId: 'corr-grace-too-soon'
				})
			);
			expect(result.applied).toBe(false);
			expect((await readListing(db)).state).toBe('paid_listed');
		});
	});

	it('does not unpublish a listing whose grace was re-armed', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'grace',
				graceEndsAt: new Date('2026-12-08T00:00:00.000Z'),
				...NO_CARD
			});
			const result = await db.transaction((tx) =>
				unpublishAfterGrace(tx, {
					providerProfileId: PROVIDER,
					now: NOW,
					correlationId: 'corr-grace-rearmed'
				})
			);
			expect(result.applied).toBe(false);
			expect((await readListing(db)).state).toBe('grace');
		});
	});

	it('refunding a paid invoice to credit settles an overdue listing', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'grace',
				graceEndsAt: new Date('2026-12-08T00:00:00.000Z'),
				...NO_CARD
			});
			const invoiceId = crypto.randomUUID();
			await db.insert(invoices).values({
				id: invoiceId,
				providerProfileId: PROVIDER,
				lineItem: 'listing',
				amountCents: 9900,
				currency: 'ZAR',
				status: 'paid',
				rail: 'manual_eft',
				amountPaidCents: 9900,
				issuedAt: NOW,
				paidAt: NOW
			});

			const refund = await recordInvoiceRefund(db, {
				invoiceId,
				amountCents: 9900,
				method: 'credit',
				reason: 'Returned to credit',
				admin: ADMIN,
				now: NOW,
				correlationId: 'corr-refund-credit-settle'
			});
			expect(refund).toMatchObject({ ok: true, value: { fullyRefunded: true } });
			expect((await readListing(db)).state).toBe('paid_listed');
			expect(await creditOf(db)).toBe(0);
		});
	});

	it('settles an overdue partially paid invoice when credit covers its remaining balance', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			await setListing(db, {
				state: 'grace',
				graceEndsAt: new Date('2026-12-08T00:00:00.000Z'),
				...NO_CARD
			});
			const invoiceId = crypto.randomUUID();
			await db.insert(invoices).values({
				id: invoiceId,
				providerProfileId: PROVIDER,
				lineItem: 'listing',
				amountCents: 9900,
				amountPaidCents: 6000,
				currency: 'ZAR',
				status: 'pending',
				issuedAt: NOW
			});
			const settled = await db.transaction(async (tx) => {
				await appendCreditEntry(tx, {
					providerProfileId: PROVIDER,
					amountCents: 3900,
					reason: 'unapplied_payment',
					sourceRef: 'partial-invoice-regression',
					now: NOW,
					correlationId: 'corr-partial-credit'
				});
				return settleOverdueListingFromCredit(tx, {
					providerProfileId: PROVIDER,
					now: NOW,
					correlationId: 'corr-partial-credit'
				});
			});
			expect(settled).toBe(true);
			expect((await readListing(db)).state).toBe('paid_listed');
			expect(await creditOf(db)).toBe(0);
			expect((await db.select().from(invoices).where(eq(invoices.id, invoiceId)))[0]).toMatchObject(
				{
					status: 'paid',
					amountPaidCents: 9900
				}
			);
		});
	});

	it('lets only one concurrent voucher redemption reach the issuer', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			enableAllRails();
			await setListing(db, {
				state: 'grace',
				graceEndsAt: new Date('2026-12-08T00:00:00.000Z'),
				...NO_CARD
			});
			getFakeVoucherIssuer('1voucher').issue('1111222233334444', 9900);
			const started = await startTopUpForOwner(db, adapters(), OWNER, {
				lineItem: 'listing',
				rail: 'voucher',
				appOrigin: ORIGIN,
				now: NOW,
				correlationId: 'corr-voucher-start'
			});
			expect(started.ok).toBe(true);
			if (!started.ok || started.value.kind !== 'voucher_form') {
				throw new Error('expected voucher form');
			}
			const invoiceId = started.value.invoiceId;
			const redeem = (correlationId: string) =>
				redeemVoucherForOwner(db, adapters(), OWNER, {
					invoiceId,
					issuer: '1voucher',
					pin: '1111222233334444',
					clientIp: '203.0.113.9',
					now: NOW,
					correlationId
				});
			const results = await Promise.all([redeem('corr-voucher-a'), redeem('corr-voucher-b')]);
			const paid = results.filter((result) => result.ok && result.value.outcome === 'paid');
			const blocked = results.filter((result) => !result.ok);
			expect(paid.length).toBeGreaterThanOrEqual(1);
			expect(paid.length + blocked.length).toBe(2);
			expect((await readListing(db)).state).toBe('paid_listed');
			const paidInvoices = await db
				.select()
				.from(invoices)
				.where(eq(invoices.providerProfileId, PROVIDER));
			expect(paidInvoices.filter((invoice) => invoice.status === 'paid')).toHaveLength(1);
		});
	});
});
