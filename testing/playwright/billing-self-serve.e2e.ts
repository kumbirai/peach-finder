import { expect, test } from './e2e-fixtures';
import { restoreSeedBilling } from './billing-seed';
import AxeBuilder from '@axe-core/playwright';
import { SEED_DUAL_ROLE_EMAIL, SEED_DUAL_ROLE_PASSWORD } from '../../scripts/seed-core';
import { assertPrimaryListingLive } from './live-backend-assert';
import { formatRand } from '../../src/lib/format-rand';

async function signInAsSeedProvider(page: import('@playwright/test').Page) {
	await page.goto('/sign-in?flow=sign-in&returnTo=/provider/billing');
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Email').fill(SEED_DUAL_ROLE_EMAIL);
	await page.getByLabel('Password').fill(SEED_DUAL_ROLE_PASSWORD);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page).toHaveURL((url) => url.pathname === '/provider/billing', { timeout: 15_000 });
}

test.describe('US-BILL-03 painless self-serve billing (live stack)', () => {
	test.afterAll(async ({ playwright }, testInfo) => {
		const request = await playwright.request.newContext({
			baseURL: testInfo.project.use.baseURL
		});
		await restoreSeedBilling(request);
		await request.dispose();
	});

	test('TC-BILL-03a: card capture uses PSP-hosted page, never Peach Finder fields', async ({
		page
	}) => {
		await signInAsSeedProvider(page);
		await expect(page.getByTestId('provider-billing-page')).toBeVisible();

		const rejected = await page.request.post('/api/billing/payment-method', {
			data: { cardNumber: '4111111111111111', cvv: '123' }
		});
		expect(rejected.status()).toBe(422);
		const rejectedBody = (await rejected.json()) as {
			error: { message: string; fields: Array<{ message: string }> | null };
		};
		expect(rejectedBody.error.fields?.[0]?.message).toMatch(/secure payment partner/i);

		const init = await page.request.post('/api/billing/payment-method', {
			data: { returnUrl: `${page.url().split('/provider')[0]}/provider/billing?payment=complete` }
		});
		expect(init.ok(), await init.text()).toBeTruthy();
		const initBody = (await init.json()) as {
			data: { authorizationUrl: string; reference: string };
		};
		expect(initBody.data.authorizationUrl).toContain('/provider/billing/payment-method/hosted');

		await page.goto(initBody.data.authorizationUrl);
		await expect(page.getByTestId('billing-hosted-payment-page')).toBeVisible();
		await page.getByRole('button', { name: 'Save card securely' }).click();
		await expect(page).toHaveURL((url) => url.pathname === '/provider/billing', {
			timeout: 15_000
		});
		await expect(page.getByTestId('billing-payment-on-file')).toContainText(/4242/);
	});

	test('TC-BILL-03b: price shown before purchase on billing page', async ({ page }) => {
		await signInAsSeedProvider(page);

		const priceRes = await page.request.get('/api/billing/price');
		expect(priceRes.ok()).toBeTruthy();
		const priceBody = (await priceRes.json()) as {
			data: {
				listing: { amountCents: number; amountLabel: string };
				featuring: { amountCents: number; amountLabel: string };
			};
		};
		const { listing, featuring } = priceBody.data;
		expect(listing.amountLabel).toBe(formatRand(listing.amountCents));
		expect(featuring.amountLabel).toBe(formatRand(featuring.amountCents));

		const priceList = page.getByTestId('billing-price-list');
		await expect(priceList).toBeVisible();
		await expect(priceList).toContainText(/Listing subscription/i);
		await expect(priceList).toContainText(/Featuring add-on/i);
		await expect(priceList).toContainText(listing.amountLabel);
		await expect(priceList).toContainText(featuring.amountLabel);
	});

	test('TC-BILL-03c: cancel renewal keeps listing live to period end', async ({ page }) => {
		await signInAsSeedProvider(page);

		const seedRes = await page.request.post('/api/dev/billing-paid-listing', {
			data: { currentPeriodEndsAt: '2026-10-15T00:00:00.000Z' }
		});
		expect(seedRes.ok(), await seedRes.text()).toBeTruthy();

		await page.reload();
		await expect(page.getByTestId('billing-cancel-renewal')).toBeVisible();
		await expect(
			page.getByTestId('billing-cancel-renewal').getByRole('button', { name: /Cancel renewal/i })
		).toBeEnabled({ timeout: 15_000 });

		await page
			.getByTestId('billing-cancel-renewal')
			.getByRole('button', { name: /Cancel renewal/i })
			.click();

		const statusRes = await page.request.get('/api/billing/status');
		expect(statusRes.ok()).toBeTruthy();
		const statusBody = (await statusRes.json()) as { data: { state: string } };
		expect(statusBody.data.state).toBe('paid_listed');

		await expect(page.getByTestId('billing-renewal-cancelled')).toBeVisible();
		await expect(page.getByTestId('billing-renewal-cancelled')).toContainText(/stays live/i);
	});

	test('TC-BILL-03d: itemized billing history after multiple events', async ({ page }) => {
		await signInAsSeedProvider(page);

		const historyUrl = '/api/billing/history?limit=100';
		const beforeRes = await page.request.get(historyUrl);
		expect(beforeRes.ok()).toBeTruthy();
		const beforeBody = (await beforeRes.json()) as { data: unknown[] };
		const beforeCount = beforeBody.data.length;

		const seedRes = await page.request.post('/api/dev/billing-seed-invoices', {
			data: { count: 2 }
		});
		expect(seedRes.ok(), await seedRes.text()).toBeTruthy();
		const seedBody = (await seedRes.json()) as {
			data: { inserted: number; pspInvoiceRefs: string[] };
		};
		expect(seedBody.data.inserted).toBe(2);
		expect(seedBody.data.pspInvoiceRefs).toHaveLength(2);

		const historyRes = await page.request.get(historyUrl);
		expect(historyRes.ok()).toBeTruthy();
		const historyBody = (await historyRes.json()) as {
			data: Array<{ lineItemLabel: string; pspInvoiceRef: string | null }>;
		};
		// The history endpoint clamps a page at 50, so a full page stays 50 when two newer rows arrive.
		expect(historyBody.data.length).toBe(Math.min(50, beforeCount + seedBody.data.inserted));
		expect(historyBody.data.some((row) => row.lineItemLabel.includes('Listing'))).toBeTruthy();
		for (const ref of seedBody.data.pspInvoiceRefs) {
			expect(historyBody.data.some((row) => row.pspInvoiceRef === ref)).toBeTruthy();
		}

		await page.reload();
		await expect(page.getByTestId('billing-history-list')).toBeVisible();
		const historyList = page.getByTestId('billing-history-list');
		for (const ref of seedBody.data.pspInvoiceRefs) {
			await expect(historyList).toContainText(ref);
		}
		expect(await historyList.locator('li').count()).toBeLessThanOrEqual(20);

		await page.setViewportSize({ width: 320, height: 844 });
		const receiptLink = page
			.getByTestId('billing-history-list')
			.getByRole('link', { name: 'Download receipt' })
			.first();
		await expect(receiptLink).toBeVisible();
		const receiptPath = await receiptLink.getAttribute('href');
		expect(receiptPath).toMatch(/^\/api\/billing\/receipts\//);
		const [download] = await Promise.all([page.waitForEvent('download'), receiptLink.click()]);
		expect(download.suggestedFilename()).toMatch(/^peach-finder-receipt-.*\.txt$/);
		const receipt = await page.request.get(receiptPath!);
		expect(receipt.ok()).toBe(true);
		expect(await receipt.text()).toContain('Total paid:');

		await assertPrimaryListingLive(page.request);
		const axe = await new AxeBuilder({ page })
			.include('[data-testid="provider-billing-page"]')
			.analyze();
		expect(axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual(
			[]
		);
	});
});
