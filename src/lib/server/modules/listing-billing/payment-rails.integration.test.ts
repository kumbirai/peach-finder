import { describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { withTestDatabase } from '../../db/test-harness';
import { asId } from '../../shared/ids';
import {
	adapters,
	countRows,
	creditOf,
	enableAllRails,
	invoicesOf,
	NO_CARD,
	ORIGIN,
	OWNER,
	PROVIDER,
	readListing,
	setConfig,
	setListing,
	setupBillingDatabase,
	TEST_LISTING_PRICE_CENTS
} from './billing.integration-support';
import {
	applyStatementLine,
	completeHostedTopUpForOwner,
	dismissStatementLine,
	getSelfServeBillingForOwner,
	importStatement,
	listStatementLines,
	recordCreditPayout,
	recordInvoiceRefund,
	redeemVoucherForOwner,
	removePaymentMethodForOwner,
	startTopUpForOwner,
	type TopUpStep
} from './index';
import { getFakeOpenBankingProvider } from './infra/fake-open-banking';
import { getFakePaymentGateway } from './infra/fake-payment-gateway';
import { getFakeVoucherIssuer } from './infra/fake-voucher-issuers';
import { processPaystackWebhook } from './infra/webhook-handler';
import { parsePaystackWebhookBody } from './infra/webhook-signature';

type Db = Parameters<typeof startTopUpForOwner>[0];

const ADMIN = { id: asId<'UserId'>('01900000-0000-7000-8000-000000000097') };
const NOW = new Date('2026-12-01T09:00:00.000Z');

async function topUp(
	db: Db,
	rail: Parameters<typeof startTopUpForOwner>[3]['rail'],
	lineItem: 'listing' | 'featuring' = 'listing'
) {
	const result = await startTopUpForOwner(db, adapters(), OWNER, {
		lineItem,
		rail,
		appOrigin: ORIGIN,
		now: NOW,
		correlationId: `corr-top-up-${rail}`
	});
	if (!result.ok) throw new Error(`top-up failed: ${JSON.stringify(result.error)}`);
	return result.value;
}

function eftStep(step: TopUpStep) {
	if (step.kind !== 'eft_instructions')
		throw new Error(`expected EFT instructions, got ${step.kind}`);
	return step;
}

function statement(rows: string[]): string {
	return ['Date,Description,Amount,Balance', ...rows].join('\n');
}

async function prepareLapsedProvider(db: Db, state: 'grace' | 'unpublished' = 'grace') {
	await setupBillingDatabase(db);
	enableAllRails();
	await setListing(db, { state, graceEndsAt: new Date('2026-12-05T00:00:00.000Z'), ...NO_CARD });
}

describe('FR-MONET-10 manual EFT and reconciliation (US-BILL-06, US-ADMIN-09)', () => {
	it('TC-BILL-06b / TC-ADMIN-09a-c: reference issued once, statement matched, applied exactly once', async () => {
		await withTestDatabase(async (db) => {
			await prepareLapsedProvider(db, 'unpublished');

			const first = eftStep(await topUp(db, 'manual_eft'));
			expect(first.reference).toMatch(/^PF[0-9A-HJKMNP-TV-Z]{8}$/);
			expect(first.amountDueCents).toBe(TEST_LISTING_PRICE_CENTS);
			expect(first.bankDetails.accountNumber).toBe('62123456789');
			expect(first.payBy).toBe('2026-12-15T09:00:00.000Z');
			const again = eftStep(await topUp(db, 'manual_eft'));
			expect(again.reference).toBe(first.reference);
			expect(await invoicesOf(db)).toHaveLength(1);

			const csv = statement([
				`2026-12-02,ACB CREDIT ${first.reference.slice(0, 5)} ${first.reference.slice(5)},99.00,1099.00`,
				'2026-12-02,SALARY,5000.00,6099.00',
				'2026-12-02,BANK FEE,-5.00,6094.00'
			]);
			const imported = await importStatement(db, {
				csv,
				admin: ADMIN,
				now: NOW,
				correlationId: 'corr-import-1'
			});
			expect(imported).toMatchObject({
				ok: true,
				value: { imported: 2, suggested: 1, unmatched: 1, duplicates: 0, skippedDebits: 1 }
			});
			const reimported = await importStatement(db, {
				csv,
				admin: ADMIN,
				now: NOW,
				correlationId: 'corr-import-2'
			});
			expect(reimported).toMatchObject({ ok: true, value: { imported: 0, duplicates: 2 } });

			const [suggested] = await listStatementLines(db, { states: ['suggested'], limit: 10 });
			expect(suggested?.matchNote).toMatch(/Matches/);
			const applied = await applyStatementLine(db, {
				lineId: suggested!.id,
				target: { kind: 'suggested' },
				note: '',
				admin: ADMIN,
				now: NOW,
				correlationId: 'corr-apply'
			});
			expect(applied).toMatchObject({ ok: true, value: { outcome: { status: 'paid' } } });
			expect((await readListing(db)).state).toBe('paid_listed');
			const [invoice] = await invoicesOf(db);
			expect(invoice).toMatchObject({ status: 'paid', rail: 'manual_eft' });

			const twice = await applyStatementLine(db, {
				lineId: suggested!.id,
				target: { kind: 'suggested' },
				note: '',
				admin: ADMIN,
				now: NOW,
				correlationId: 'corr-apply-again'
			});
			expect(twice).toEqual({
				ok: false,
				error: { kind: 'conflict', reason: 'EFT_LINE_ALREADY_APPLIED' }
			});
			const appliedAudits = await countRows(
				db,
				sql`select count(*)::int as count from shared.audit_log where action = 'listing-billing.eft_applied'`
			);
			expect(appliedAudits).toBe(1);
			const unpublishOrReview = await countRows(
				db,
				sql`select count(*)::int as count from shared.audit_log
					where action like 'trust-and-safety.%' or action like 'moderation.%'`
			);
			expect(unpublishOrReview).toBe(0);

			const [salary] = await listStatementLines(db, { states: ['unmatched'], limit: 10 });
			expect(salary?.matchNote).toMatch(/No Peach Finder payment reference/);
			const noNote = await dismissStatementLine(db, {
				lineId: salary!.id,
				note: ' ',
				admin: ADMIN,
				now: NOW,
				correlationId: 'c'
			});
			expect(noNote).toMatchObject({ ok: false, error: { kind: 'validation_failed' } });
			const dismissed = await dismissStatementLine(db, {
				lineId: salary!.id,
				note: 'Owner salary, not a provider payment',
				admin: ADMIN,
				now: NOW,
				correlationId: 'corr-dismiss'
			});
			expect(dismissed).toMatchObject({ ok: true, value: { state: 'dismissed' } });
		});
	});

	it('TC-ADMIN-09d/e: overpayment becomes credit, underpayment stays open, a late payment still counts', async () => {
		await withTestDatabase(async (db) => {
			await prepareLapsedProvider(db);
			const { reference } = eftStep(await topUp(db, 'manual_eft'));

			await importStatement(db, {
				csv: statement([`2026-12-02,${reference},50.00,50.00`]),
				admin: ADMIN,
				now: NOW,
				correlationId: 'corr-under'
			});
			const [under] = await listStatementLines(db, { states: ['unmatched'], limit: 5 });
			expect(under?.matchNote).toMatch(/less than the R99 due/);
			const noReason = await applyStatementLine(db, {
				lineId: under!.id,
				target: { kind: 'reference', reference },
				note: '',
				admin: ADMIN,
				now: NOW,
				correlationId: 'c'
			});
			expect(noReason).toMatchObject({ ok: false, error: { kind: 'validation_failed' } });
			const partial = await applyStatementLine(db, {
				lineId: under!.id,
				target: { kind: 'reference', reference },
				note: 'Provider paid half first',
				admin: ADMIN,
				now: NOW,
				correlationId: 'corr-under-apply'
			});
			expect(partial).toMatchObject({
				ok: true,
				value: { outcome: { status: 'partial', remainingDueCents: 4900 } }
			});
			expect((await readListing(db)).state).toBe('grace');
			const billing = await getSelfServeBillingForOwner(db, OWNER);
			expect(billing?.payment.openInvoices[0]).toMatchObject({
				amountDueCents: 4900,
				partlyPaid: true,
				eftReference: reference
			});

			await importStatement(db, {
				csv: statement([`2026-12-03,${reference},100.00,150.00`]),
				admin: ADMIN,
				now: NOW,
				correlationId: 'corr-over'
			});
			const [over] = await listStatementLines(db, { states: ['unmatched'], limit: 5 });
			const settled = await applyStatementLine(db, {
				lineId: over!.id,
				target: { kind: 'reference', reference },
				note: 'Rest of the month plus a bit',
				admin: ADMIN,
				now: NOW,
				correlationId: 'corr-over-apply'
			});
			expect(settled).toMatchObject({
				ok: true,
				value: { outcome: { status: 'paid', overflowCents: 5100 } }
			});
			expect((await readListing(db)).state).toBe('paid_listed');
			expect(await creditOf(db)).toBe(5100);

			await importStatement(db, {
				csv: statement([`2026-12-04,${reference},99.00,249.00`]),
				admin: ADMIN,
				now: NOW,
				correlationId: 'corr-late'
			});
			const [late] = await listStatementLines(db, { states: ['unmatched'], limit: 5 });
			expect(late?.matchNote).toMatch(/already paid/);
			const credited = await applyStatementLine(db, {
				lineId: late!.id,
				target: { kind: 'reference', reference },
				note: 'Paid twice',
				admin: ADMIN,
				now: NOW,
				correlationId: 'corr-late-apply'
			});
			expect(credited).toMatchObject({
				ok: true,
				value: { outcome: { status: 'credited', creditedCents: 9900 } }
			});
			expect(await creditOf(db)).toBe(15000);
		});
	});

	it('TC-ADMIN-09e: a payment with no invoice goes to a chosen provider and republishes when it covers a month', async () => {
		await withTestDatabase(async (db) => {
			await prepareLapsedProvider(db, 'unpublished');
			await importStatement(db, {
				csv: statement(['2026-12-02,CASH DEPOSIT JORDAN,120.00,120.00']),
				admin: ADMIN,
				now: NOW,
				correlationId: 'corr-cash'
			});
			const [line] = await listStatementLines(db, { states: ['unmatched'], limit: 5 });
			const result = await applyStatementLine(db, {
				lineId: line!.id,
				target: { kind: 'credit', providerProfileId: PROVIDER },
				note: 'Provider confirmed by phone',
				admin: ADMIN,
				now: NOW,
				correlationId: 'corr-cash-apply'
			});
			expect(result).toMatchObject({ ok: true, value: { outcome: { status: 'credited_only' } } });
			expect((await readListing(db)).state).toBe('paid_listed');
			expect(await creditOf(db)).toBe(2100);
		});
	});

	it('TC-ADMIN-09g: refunds are recorded, never initiated, and card refunds stay in Paystack', async () => {
		await withTestDatabase(async (db) => {
			await prepareLapsedProvider(db);
			const { reference, invoiceId } = eftStep(await topUp(db, 'manual_eft'));
			await importStatement(db, {
				csv: statement([`2026-12-02,${reference},99.00,99.00`]),
				admin: ADMIN,
				now: NOW,
				correlationId: 'c1'
			});
			const [line] = await listStatementLines(db, { states: ['suggested'], limit: 5 });
			await applyStatementLine(db, {
				lineId: line!.id,
				target: { kind: 'suggested' },
				note: '',
				admin: ADMIN,
				now: NOW,
				correlationId: 'c2'
			});

			const tooMuch = await recordInvoiceRefund(db, {
				invoiceId,
				amountCents: 10000,
				method: 'bank_transfer',
				reason: 'Duplicate',
				admin: ADMIN,
				now: NOW,
				correlationId: 'c3'
			});
			expect(tooMuch).toMatchObject({ ok: false, error: { kind: 'validation_failed' } });
			const half = await recordInvoiceRefund(db, {
				invoiceId,
				amountCents: 4900,
				method: 'credit',
				reason: 'Goodwill',
				admin: ADMIN,
				now: NOW,
				correlationId: 'c4'
			});
			expect(half).toEqual({ ok: true, value: { refundedCents: 4900, fullyRefunded: false } });
			expect(await creditOf(db)).toBe(4900);
			const rest = await recordInvoiceRefund(db, {
				invoiceId,
				amountCents: 5000,
				method: 'bank_transfer',
				reason: 'Closed account',
				admin: ADMIN,
				now: NOW,
				correlationId: 'c5'
			});
			expect(rest).toEqual({ ok: true, value: { refundedCents: 9900, fullyRefunded: true } });
			expect((await invoicesOf(db))[0]?.status).toBe('refunded');

			const overdraw = await recordCreditPayout(db, {
				providerProfileId: PROVIDER,
				amountCents: 5000,
				reason: 'Cash back',
				admin: ADMIN,
				now: NOW,
				correlationId: 'c6'
			});
			expect(overdraw).toMatchObject({ ok: false, error: { kind: 'validation_failed' } });
			const payout = await recordCreditPayout(db, {
				providerProfileId: PROVIDER,
				amountCents: 4900,
				reason: 'Cash back',
				admin: ADMIN,
				now: NOW,
				correlationId: 'c7'
			});
			expect(payout).toEqual({ ok: true, value: { balanceCents: 0 } });

			const cardPaid = await db.execute(sql`
				insert into listing_billing.invoice (id, provider_profile_id, line_item, amount_cents, status, rail, amount_paid_cents)
				values (${crypto.randomUUID()}, ${PROVIDER}, 'listing', 9900, 'paid', 'card', 9900) returning id`);
			const cardInvoiceId = (cardPaid as unknown as Array<{ id: string }>)[0]!.id;
			const card = await recordInvoiceRefund(db, {
				invoiceId: cardInvoiceId,
				amountCents: 9900,
				method: 'bank_transfer',
				reason: 'x',
				admin: ADMIN,
				now: NOW,
				correlationId: 'c8'
			});
			expect(card).toMatchObject({ ok: false, error: { kind: 'precondition_failed' } });
		});
	});
});

describe('FR-MONET-10 vouchers (US-BILL-06)', () => {
	it('TC-BILL-06c/d: partial issuers take only what is due; full-value issuers overflow to credit', async () => {
		await withTestDatabase(async (db) => {
			await prepareLapsedProvider(db, 'unpublished');
			getFakeVoucherIssuer('1voucher').issue('1111222233334444', 15000);
			const form = await topUp(db, 'voucher');
			expect(form).toMatchObject({
				kind: 'voucher_form',
				amountDueCents: 9900,
				issuers: ['1voucher', 'ott', 'bluvoucher']
			});
			if (form.kind !== 'voucher_form') return;

			const partial = await redeemVoucherForOwner(db, adapters(), OWNER, {
				invoiceId: form.invoiceId,
				issuer: '1voucher',
				pin: '1111 2222 3333 4444',
				clientIp: '203.0.113.1',
				now: NOW,
				correlationId: 'corr-1voucher'
			});
			expect(partial).toMatchObject({ ok: true, value: { outcome: 'paid' } });
			expect((await readListing(db)).state).toBe('paid_listed');
			expect(await creditOf(db)).toBe(0);

			getFakeVoucherIssuer('ott').issue('555566667777', 15000);
			const next = await topUp(db, 'voucher');
			if (next.kind !== 'voucher_form') throw new Error('expected voucher form');
			const full = await redeemVoucherForOwner(db, adapters(), OWNER, {
				invoiceId: next.invoiceId,
				issuer: 'ott',
				pin: '555566667777',
				clientIp: '203.0.113.1',
				now: NOW,
				correlationId: 'corr-ott'
			});
			expect(full).toMatchObject({ ok: true, value: { outcome: 'paid' } });
			expect(await creditOf(db)).toBe(5100);
			expect((await readListing(db)).currentPeriodEndsAt?.toISOString()).toBe(
				'2027-02-01T09:00:00.000Z'
			);
		});
	});

	it('TC-BILL-06e/f: PINs are never stored; wrong PINs get one generic answer, then a throttle', async () => {
		await withTestDatabase(async (db) => {
			await prepareLapsedProvider(db);
			setConfig('listing-billing.voucher_max_attempts_per_hour', 3);
			const form = await topUp(db, 'voucher');
			if (form.kind !== 'voucher_form') throw new Error('expected voucher form');
			const attempt = (pin: string) =>
				redeemVoucherForOwner(db, adapters(), OWNER, {
					invoiceId: form.invoiceId,
					issuer: 'ott',
					pin,
					clientIp: '203.0.113.9',
					now: NOW,
					correlationId: 'corr-bad-pin'
				});

			const shape = await attempt('12345');
			expect(shape).toMatchObject({ ok: false, error: { kind: 'validation_failed' } });
			for (const pin of ['999999999991', '999999999992', '999999999993']) {
				expect(await attempt(pin)).toEqual({
					ok: false,
					error: { kind: 'precondition_failed', reason: 'VOUCHER_REJECTED' }
				});
			}
			expect(await attempt('999999999994')).toMatchObject({
				ok: false,
				error: { kind: 'rate_limited', reason: 'VOUCHER_ATTEMPTS_EXCEEDED' }
			});

			const leaked = await countRows(
				db,
				sql`select count(*)::int as count from (
					select metadata::text as t from shared.audit_log
					union all select row_to_json(v)::text from listing_billing.voucher_redemption v
					union all select payload::text from shared.outbox
				) everything where t like '%99999999999%'`
			);
			expect(leaked).toBe(0);
			const stored = await countRows(
				db,
				sql`select count(*)::int as count from listing_billing.voucher_redemption where pin_last4 = '9991'`
			);
			expect(stored).toBe(1);
		});
	});

	it('TC-BILL-06g: a redemption whose answer was lost is resolved before any retry — never twice', async () => {
		await withTestDatabase(async (db) => {
			await prepareLapsedProvider(db);
			getFakeVoucherIssuer('bluvoucher').issue('1234123412341234', 9900, {
				loseNextResponse: true
			});
			const form = await topUp(db, 'voucher');
			if (form.kind !== 'voucher_form') throw new Error('expected voucher form');
			const redeem = () =>
				redeemVoucherForOwner(db, adapters(), OWNER, {
					invoiceId: form.invoiceId,
					issuer: 'bluvoucher',
					pin: '1234123412341234',
					clientIp: '203.0.113.2',
					now: NOW,
					correlationId: 'corr-lost'
				});

			expect(await redeem()).toEqual({
				ok: false,
				error: { kind: 'unavailable', dependency: 'voucher_issuer' }
			});
			expect((await readListing(db)).state).toBe('grace');
			expect(await redeem()).toMatchObject({ ok: true, value: { outcome: 'paid' } });
			expect((await readListing(db)).state).toBe('paid_listed');
			const redeemed = await countRows(
				db,
				sql`select count(*)::int as count from listing_billing.voucher_redemption where status = 'redeemed'`
			);
			expect(redeemed).toBe(1);
			const paid = (await invoicesOf(db)).filter((invoice) => invoice.status === 'paid');
			expect(paid).toHaveLength(1);
		});
	});
});

describe('FR-MONET-10 hosted rails (US-BILL-06)', () => {
	it('TC-BILL-06h: Paystack EFT / Capitec Pay lands once via callback and webhook, storing no card', async () => {
		await withTestDatabase(async (db) => {
			await prepareLapsedProvider(db, 'unpublished');
			const step = await topUp(db, 'paystack_eft');
			expect(step.kind).toBe('redirect');
			const [invoice] = await invoicesOf(db);
			const reference = invoice!.pspInvoiceRef!;
			expect(invoice?.rail).toBe('paystack_eft');

			const fake = getFakePaymentGateway(ORIGIN);
			expect(fake.completeHostedPayment(reference, 'success')).toContain(
				'/provider/billing/top-up/complete'
			);
			const viaCallback = await completeHostedTopUpForOwner(db, adapters(), OWNER, {
				psp: 'paystack',
				reference,
				now: NOW,
				correlationId: 'corr-callback'
			});
			expect(viaCallback).toMatchObject({ ok: true, value: { outcome: 'paid' } });

			const event = parsePaystackWebhookBody(fake.buildWebhook(reference)!.body)!;
			for (const run of [1, 2]) {
				const replay = await processPaystackWebhook(db, event, `corr-webhook-${run}`, NOW);
				expect(replay).toEqual({ status: 'processed', settlement: 'duplicate' });
			}
			const listing = await readListing(db);
			expect(listing.state).toBe('paid_listed');
			expect(listing.pspAuthorizationCode).toBeNull();
			expect((await invoicesOf(db)).map((row) => [row.status, row.rail])).toEqual([
				['paid', 'paystack_eft']
			]);
		});
	});

	it('an abandoned checkout frees the invoice; a failed hosted payment never starts grace', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			enableAllRails();
			await setListing(db, {
				state: 'paid_listed',
				currentPeriodEndsAt: new Date('2026-12-20T00:00:00.000Z'),
				...NO_CARD
			});
			await topUp(db, 'open_banking');
			const [invoice] = await invoicesOf(db);
			const fake = getFakeOpenBankingProvider(ORIGIN);
			fake.completeHostedPayment(invoice!.pspInvoiceRef!, 'abandoned');
			const result = await completeHostedTopUpForOwner(db, adapters(), OWNER, {
				psp: 'open_banking',
				reference: invoice!.pspInvoiceRef!,
				now: NOW,
				correlationId: 'corr-abandoned'
			});
			expect(result).toMatchObject({ ok: true, value: { outcome: 'declined' } });
			const [after] = await invoicesOf(db);
			expect(after).toMatchObject({ status: 'pending', rail: null, pspInvoiceRef: null });
			expect((await readListing(db)).state).toBe('paid_listed');
			expect(
				fake.parseWebhook('{"id":"x"}', new Headers({ 'x-fake-open-banking-signature': 'bad' }))
			).toBeNull();
		});
	});

	it('TC-BILL-06a / TC-BILL-06n: disabled rails are refused; removing the card makes renewals prepaid', async () => {
		await withTestDatabase(async (db) => {
			await setupBillingDatabase(db);
			setConfig('listing-billing.enabled_rails', ['card', 'paystack_eft']);
			await setListing(db, {
				state: 'grace',
				graceEndsAt: new Date('2026-12-05T00:00:00.000Z'),
				...NO_CARD
			});
			const refused = await startTopUpForOwner(db, adapters(), OWNER, {
				lineItem: 'listing',
				rail: 'voucher',
				appOrigin: ORIGIN,
				now: NOW,
				correlationId: 'corr-disabled'
			});
			expect(refused).toEqual({
				ok: false,
				error: { kind: 'precondition_failed', reason: 'RAIL_DISABLED' }
			});
			const billing = await getSelfServeBillingForOwner(db, OWNER);
			expect(billing?.payment.rails.map((rail) => rail.id)).toEqual(['paystack_eft']);
			expect(billing?.payment.bankDetails).toBeNull();

			const noCard = await removePaymentMethodForOwner(db, OWNER, NOW);
			expect(noCard).toMatchObject({ ok: false, error: { kind: 'precondition_failed' } });
		});
	});
});
