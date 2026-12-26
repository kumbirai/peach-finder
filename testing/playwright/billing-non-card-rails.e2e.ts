import type { APIRequestContext, Browser, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './e2e-fixtures';
import { SEED_DUAL_ROLE_EMAIL, SEED_DUAL_ROLE_PASSWORD } from '../../scripts/seed-core';
import { signInAdminViaLoginForm } from './admin-session';
import { waitForAppReady } from './app-ready';
import { restoreSeedBilling } from './billing-seed';
import { readNumericConfig, statementAmount } from './admin-config';

/**
 * E2E-6b (billing-non-card-rails.spec-design.md): prepaid top-ups on every rail, EFT
 * reconciliation in the admin console, and the billing holiday — against the live stack with the
 * app's own fake PSPs (no request interception).
 */

const RAIL_CONFIG: Record<string, unknown> = {
	'listing-billing.eft_bank_name': 'Example Bank',
	'listing-billing.eft_account_name': 'Peach Finder (Pty) Ltd',
	'listing-billing.eft_account_number': '62123456789',
	'listing-billing.eft_branch_code': '250655',
	'listing-billing.voucher_issuers': ['1voucher', 'ott', 'bluvoucher'],
	'listing-billing.enabled_rails': ['card', 'paystack_eft', 'voucher', 'manual_eft']
};

const RESTORE_CONFIG: Record<string, unknown> = {
	'listing-billing.lapse_paused': false,
	'listing-billing.enabled_rails': ['card', 'paystack_eft'],
	'listing-billing.voucher_issuers': [],
	'listing-billing.eft_bank_name': '',
	'listing-billing.eft_account_name': '',
	'listing-billing.eft_account_number': '',
	'listing-billing.eft_branch_code': ''
};

async function putConfig(admin: APIRequestContext, values: Record<string, unknown>) {
	for (const [key, value] of Object.entries(values)) {
		const res = await admin.put(`/admin/api/platform/config/${encodeURIComponent(key)}`, {
			data: { value }
		});
		expect(res.ok(), `${key}: ${await res.text()}`).toBeTruthy();
	}
}

async function providerPage(browser: Browser): Promise<Page> {
	const context = await browser.newContext();
	const page = await context.newPage();
	await page.goto('/sign-in?flow=sign-in&returnTo=/provider/billing');
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Email').fill(SEED_DUAL_ROLE_EMAIL);
	await page.getByLabel('Password').fill(SEED_DUAL_ROLE_PASSWORD);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page).toHaveURL((url) => url.pathname === '/provider/billing', { timeout: 15_000 });
	return page;
}

async function seedLapsedWithoutCard(page: Page, state: 'grace' | 'unpublished' = 'grace') {
	const graceEndsAt = new Date(Date.now() + 5 * 24 * 60 * 60_000).toISOString();
	const seeded = await page.request.post('/api/dev/billing-seed-lifecycle', {
		data: { state, graceEndsAt, paymentMethod: false, resetPayments: true }
	});
	expect(seeded.ok(), await seeded.text()).toBeTruthy();
	await page.goto('/provider/billing');
	await waitForAppReady(page);
}

async function listingState(page: Page): Promise<string> {
	const res = await page.request.get('/api/billing/status');
	return ((await res.json()) as { data: { state: string } }).data.state;
}

async function payWith(page: Page, railLabel: RegExp) {
	const panel = page.getByTestId('billing-pay-listing');
	await panel.getByRole('radio', { name: railLabel }).check();
	await panel.getByRole('button', { name: /^Pay R/ }).click();
}

test.describe('US-BILL-06 / US-ADMIN-09 non-card rails (live stack)', () => {
	test.describe.configure({ mode: 'serial' });

	let admin: Page;

	test.beforeAll(async ({ browser }) => {
		admin = await (await browser.newContext()).newPage();
		await signInAdminViaLoginForm(admin);
		await putConfig(admin.request, RAIL_CONFIG);
	});

	test.afterAll(async () => {
		await putConfig(admin.request, RESTORE_CONFIG);
		await restoreSeedBilling(admin.request);
		await admin.context().close();
	});

	test('TC-BILL-06b + TC-ADMIN-09a/b: EFT reference, statement import, match applied once', async ({
		browser
	}) => {
		const provider = await providerPage(browser);
		await seedLapsedWithoutCard(provider, 'unpublished');

		await payWith(provider, /Bank transfer/);
		const eft = provider.getByTestId('billing-pay-listing-eft');
		await expect(eft).toBeVisible();
		const reference = (
			await provider.getByTestId('billing-pay-listing-eft-reference').innerText()
		).trim();
		expect(reference).toMatch(/^PF[0-9A-HJKMNP-TV-Z]{8}$/);
		await expect(eft).toContainText('62123456789');
		await expect(eft).toContainText(/2 business days/);
		await expect(provider.locator('input[type="file"]')).toHaveCount(0);
		await expect(provider.getByRole('button', { name: 'Choose another way' })).toBeVisible();

		await provider.reload();
		await expect(provider.getByTestId('billing-pay-listing-eft-reference')).toHaveText(reference);

		await admin.goto('/admin/billing');
		await waitForAppReady(admin);
		const listingPriceCents = await readNumericConfig(
			admin.request,
			'listing-billing.listing_price_cents'
		);
		const csv = [
			'Date,Description,Amount,Balance',
			`${new Date().toISOString().slice(0, 10)},ACB CREDIT ${reference},${statementAmount(listingPriceCents)},${statementAmount(listingPriceCents + 100_000)}`
		].join('\n');
		await admin.getByLabel('…or paste the CSV').fill(csv);
		await admin.getByTestId('admin-billing-import').getByRole('button', { name: 'Import' }).click();
		await expect(admin.getByTestId('admin-billing-imported')).toContainText('1 matched');

		const matched = admin.getByTestId('admin-billing-suggested');
		await expect(matched).toContainText(reference);
		await matched.getByRole('button', { name: 'Apply payment' }).first().click();
		await expect(admin.getByText('Payment applied.')).toBeVisible();

		await expect.poll(() => listingState(provider), { timeout: 15_000 }).toBe('paid_listed');

		await admin.getByLabel('…or paste the CSV').fill(csv);
		await admin.getByTestId('admin-billing-import').getByRole('button', { name: 'Import' }).click();
		await expect(admin.getByTestId('admin-billing-imported')).toContainText('1 already imported');

		const accessibility = await new AxeBuilder({ page: admin }).analyze();
		expect(
			accessibility.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
		).toEqual([]);
		await provider.context().close();
	});

	test('TC-BILL-06c/e: a full-value voucher pays the month and the rest becomes credit', async ({
		browser
	}) => {
		const provider = await providerPage(browser);
		await seedLapsedWithoutCard(provider);
		const pin = `55${Date.now().toString().slice(-10)}`;
		const issued = await provider.request.post('/api/dev/billing-fake-psp', {
			data: { action: 'issue_voucher', issuer: 'ott', pin, valueCents: 15000 }
		});
		expect(issued.ok(), await issued.text()).toBeTruthy();

		await payWith(provider, /Prepaid voucher/);
		const form = provider.getByTestId('billing-pay-listing-voucher');
		await expect(form).toBeVisible();
		await form.getByLabel('Voucher type').selectOption('ott');
		await form.getByLabel('Voucher PIN').fill(pin);
		await form.getByRole('button', { name: 'Redeem voucher' }).click();

		await expect(provider).toHaveURL(/notice=paid/, { timeout: 15_000 });
		await expect(provider.getByTestId('billing-action-message')).toContainText(/Payment received/);
		await expect(provider.getByTestId('billing-credit-balance')).toContainText('R51');
		expect(await listingState(provider)).toBe('paid_listed');
		await expect(provider.locator('body')).not.toContainText(pin);

		const accessibility = await new AxeBuilder({ page: provider }).analyze();
		expect(
			accessibility.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
		).toEqual([]);
		await provider.context().close();
	});

	test('TC-BILL-06h: instant EFT through the hosted checkout republishes on return', async ({
		browser
	}) => {
		const provider = await providerPage(browser);
		await seedLapsedWithoutCard(provider, 'unpublished');

		await payWith(provider, /Instant EFT or Capitec Pay/);
		await expect(provider.getByTestId('billing-fake-checkout')).toBeVisible({ timeout: 15_000 });
		await provider.getByTestId('fake-checkout-pay').click();

		await expect(provider).toHaveURL(/\/provider\/billing\?notice=republish/, { timeout: 15_000 });
		await expect(provider.getByTestId('billing-action-message')).toContainText(/republished/);
		expect(await listingState(provider)).toBe('paid_listed');
		await provider.context().close();
	});

	test('TC-BILL-07a/b: the billing holiday keeps lapsed listings up, then restarts grace', async ({
		browser
	}) => {
		const provider = await providerPage(browser);
		const seeded = await provider.request.post('/api/dev/billing-seed-lifecycle', {
			data: {
				state: 'grace',
				graceEndsAt: '2026-09-01T00:00:00.000Z',
				paymentMethod: false,
				resetPayments: true
			}
		});
		expect(seeded.ok()).toBeTruthy();

		await putConfig(admin.request, { 'listing-billing.lapse_paused': true });
		const paused = await provider.request.post('/api/dev/billing-lifecycle-tick', {
			data: { now: '2026-09-05T00:00:00.000Z' }
		});
		expect(paused.ok(), await paused.text()).toBeTruthy();
		expect(
			((await paused.json()) as { data: { graceToUnpublished: number } }).data.graceToUnpublished
		).toBe(0);
		expect(await listingState(provider)).toBe('grace');

		await admin.goto('/admin/billing');
		await expect(admin.getByTestId('admin-billing-holiday')).toBeVisible();

		await putConfig(admin.request, { 'listing-billing.lapse_paused': false });
		const resumed = await provider.request.post('/api/dev/billing-lifecycle-tick', {
			data: { now: '2026-09-06T00:00:00.000Z' }
		});
		const resumedBody = (await resumed.json()) as {
			data: { pause: string; graceRearmed: number; graceToUnpublished: number };
		};
		expect(resumedBody.data).toMatchObject({
			pause: 'close',
			graceRearmed: 1,
			graceToUnpublished: 0
		});
		const status = await provider.request.get('/api/billing/status');
		const body = (await status.json()) as { data: { state: string; graceEndsAt: string } };
		expect(body.data.state).toBe('grace');
		expect(body.data.graceEndsAt).toBe('2026-09-13T00:00:00.000Z');
		await provider.context().close();
	});
});
