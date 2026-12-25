import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import {
	SEED_DUAL_ROLE_EMAIL,
	SEED_DUAL_ROLE_PASSWORD,
	SEED_DUAL_ROLE_PROFILE_ID
} from '../../scripts/seed-core';
import { waitForAppReady } from './app-ready';
import { restoreSeedBilling } from './billing-seed';
import { assertPrimaryListingLive, assertSearchContainsProfile } from './live-backend-assert';

async function resetJordanListing(page: import('@playwright/test').Page): Promise<void> {
	const paidSeed = await page.request.post('/api/dev/billing-paid-listing', { data: {} });
	expect(paidSeed.ok(), await paidSeed.text()).toBeTruthy();

	const publicProfile = await page.request.get(
		`/api/provider/profile/${SEED_DUAL_ROLE_PROFILE_ID}`
	);
	if (!publicProfile.ok()) {
		const republish = await page.request.post('/api/provider/profile/publish');
		expect(republish.ok(), await republish.text()).toBeTruthy();
	}

	await assertSearchContainsProfile(page.request, SEED_DUAL_ROLE_PROFILE_ID, '?q=Jordan');
}

async function signInAsSeedProvider(page: import('@playwright/test').Page) {
	await page.goto('/sign-in?flow=sign-in&returnTo=/provider/billing');
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Email').fill(SEED_DUAL_ROLE_EMAIL);
	await page.getByLabel('Password').fill(SEED_DUAL_ROLE_PASSWORD);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page).toHaveURL((url) => url.pathname === '/provider/billing', { timeout: 15_000 });
}

test.describe('US-BILL-04 billing lifecycle (live stack)', () => {
	test.afterAll(async ({ playwright }, testInfo) => {
		const request = await playwright.request.newContext({
			baseURL: testInfo.project.use.baseURL
		});
		await restoreSeedBilling(request);
		await request.dispose();
	});

	test('TC-BILL-04a-g: grace stays live, lapse copy is billing-framed, pay republishes', async ({
		page
	}) => {
		await signInAsSeedProvider(page);
		await resetJordanListing(page);

		const statusAfterSeed = await page.request.get('/api/billing/status');
		const statusSeedBody = (await statusAfterSeed.json()) as { data: { state: string } };
		expect(statusSeedBody.data.state).toBe('paid_listed');

		await page.request.post('/api/dev/billing-seed-lifecycle', {
			data: {
				state: 'grace',
				graceEndsAt: '2026-09-20T00:00:00.000Z'
			}
		});

		const graceStatus = await page.request.get('/api/billing/status');
		const graceBody = (await graceStatus.json()) as { data: { state: string } };
		expect(graceBody.data.state).toBe('grace');

		await assertSearchContainsProfile(page.request, SEED_DUAL_ROLE_PROFILE_ID, '?q=Jordan');

		await page.reload();
		await expect(page.getByTestId('listing-billing-what-happens-next')).toContainText(
			/visible in search/i
		);
		await expect(page.getByTestId('listing-billing-what-happens-next')).not.toContainText(
			/violation|moderation|penalty/i
		);

		await page.request.post('/api/dev/billing-seed-lifecycle', {
			data: {
				state: 'grace',
				graceEndsAt: '2026-09-01T00:00:00.000Z'
			}
		});

		const tickToUnpublished = await page.request.post('/api/dev/billing-lifecycle-tick', {
			data: { now: '2026-09-05T00:00:00.000Z' }
		});
		expect(tickToUnpublished.ok(), await tickToUnpublished.text()).toBeTruthy();

		const unpublishedStatus = await page.request.get('/api/billing/status');
		const unpublishedBody = (await unpublishedStatus.json()) as { data: { state: string } };
		expect(unpublishedBody.data.state).toBe('unpublished');

		await expect
			.poll(async () => {
				const searchAfterLapse = await page.request.get(
					`/api/discovery/search?q=${encodeURIComponent('Jordan')}`
				);
				if (!searchAfterLapse.ok()) return null;
				const searchLapseBody = (await searchAfterLapse.json()) as {
					data: Array<{ providerProfileId: string }>;
				};
				return searchLapseBody.data.some(
					(card) => card.providerProfileId === SEED_DUAL_ROLE_PROFILE_ID
				);
			})
			.toBe(false);

		await page.reload();
		await waitForAppReady(page);
		await expect(page.getByTestId('billing-pay-listing')).toBeVisible();
		const payButton = page.getByTestId('billing-pay-listing').getByRole('button');
		await expect(payButton).toBeEnabled();
		await payButton.click();
		await expect
			.poll(
				async () => {
					const status = await page.request.get('/api/billing/status');
					if (!status.ok()) return '';
					const body = (await status.json()) as { data: { state: string } };
					return body.data.state;
				},
				{ timeout: 20_000 }
			)
			.toBe('paid_listed');
		await page.goto('/provider/billing?notice=republish');
		await expect(page.getByTestId('billing-action-message')).toContainText(/republish/i, {
			timeout: 15_000
		});

		const republishedStatus = await page.request.get('/api/billing/status');
		const republishedBody = (await republishedStatus.json()) as { data: { state: string } };
		expect(republishedBody.data.state).toBe('paid_listed');

		await assertPrimaryListingLive(page.request);
		const accessibility = await new AxeBuilder({ page }).analyze();
		expect(
			accessibility.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
		).toEqual([]);
	});

	test('TC-BILL-04d/e: webhook replay is idempotent and bad signatures are rejected', async ({
		page
	}) => {
		test.setTimeout(90_000);
		await signInAsSeedProvider(page);

		const unknown = await page.request.post('/api/dev/billing-simulate-webhook', {
			data: { reference: 'pf-unknown-reference' }
		});
		expect(unknown.status()).toBe(404);

		const paidSeed = await page.request.post('/api/dev/billing-paid-listing', { data: {} });
		expect(paidSeed.ok(), await paidSeed.text()).toBeTruthy();
		const seed = await page.request.post('/api/dev/billing-seed-lifecycle', {
			data: { state: 'unpublished' }
		});
		expect(seed.ok(), await seed.text()).toBeTruthy();

		const payRes = await page.request.post('/api/billing/subscription/pay');
		expect(payRes.ok(), await payRes.text()).toBeTruthy();
		const payBody = (await payRes.json()) as {
			data: { kind: string; progress: { outcome: string; invoiceId: string } };
		};
		expect(payBody.data).toMatchObject({ kind: 'settled', progress: { outcome: 'paid' } });

		const history = await page.request.get('/api/billing/history?limit=5');
		const historyBody = (await history.json()) as {
			data: Array<{ id: string; pspInvoiceRef: string | null }>;
		};
		const reference = historyBody.data.find(
			(row) => row.id === payBody.data.progress.invoiceId
		)?.pspInvoiceRef;
		expect(reference).toBeTruthy();

		const replay = await page.request.post('/api/dev/billing-simulate-webhook', {
			data: { reference }
		});
		expect(replay.ok(), await replay.text()).toBeTruthy();
		const replayBody = (await replay.json()) as {
			data: { status: string; settlement: string; webhookBody: string; signature: string };
		};
		expect(replayBody.data).toMatchObject({ status: 'processed', settlement: 'duplicate' });

		const publicReplay = await page.request.post('/api/billing/webhooks/paystack', {
			headers: {
				'paystack-signature': replayBody.data.signature,
				'content-type': 'application/json'
			},
			data: replayBody.data.webhookBody
		});
		expect(publicReplay.ok()).toBeTruthy();
		expect(((await publicReplay.json()) as { data: { settlement: string } }).data.settlement).toBe(
			'duplicate'
		);

		const afterReplay = await page.request.get('/api/billing/history?limit=50');
		const afterBody = (await afterReplay.json()) as { data: Array<{ id: string }> };
		expect(afterBody.data.filter((row) => row.id === payBody.data.progress.invoiceId)).toHaveLength(
			1
		);

		const badSignature = await page.request.post('/api/billing/webhooks/paystack', {
			headers: {
				'paystack-signature': `t=${Math.floor(Date.now() / 1000)},v1=whk_fake:invalid`,
				'content-type': 'application/json'
			},
			data: '{"event":"charge.success","data":{}}'
		});
		expect(badSignature.status()).toBe(401);

		const status = await page.request.get('/api/billing/status');
		const statusBody = (await status.json()) as { data: { state: string } };
		expect(statusBody.data.state).toBe('paid_listed');

		await page.reload();
		await expect(page.getByTestId('listing-billing-what-happens-next')).toBeVisible();
		await expect(page.getByTestId('billing-price-list')).toBeVisible();
	});

	test('TC-BILL-05a/b: featuring requires active listing and force-lapses with listing', async ({
		page
	}) => {
		await signInAsSeedProvider(page);

		await page.request.post('/api/dev/billing-seed-lifecycle', {
			data: { state: 'unpublished' }
		});

		const blocked = await page.request.post('/api/billing/featuring');
		expect(blocked.status()).toBe(412);

		const paidSeed = await page.request.post('/api/dev/billing-paid-listing', { data: {} });
		expect(paidSeed.ok(), await paidSeed.text()).toBeTruthy();

		await page.reload();
		await expect(page.getByTestId('billing-featuring-actions')).toBeVisible();
		const purchaseButton = page
			.getByTestId('billing-featuring-actions')
			.getByRole('button', { name: /Add featuring/i });
		await expect(purchaseButton).toBeEnabled({ timeout: 15_000 });

		const purchaseRes = await page.request.post('/api/billing/featuring');
		expect(purchaseRes.ok(), await purchaseRes.text()).toBeTruthy();

		await page.reload();
		await expect(page.getByTestId('billing-featuring-active')).toBeVisible({ timeout: 15_000 });
		await expect(page.getByTestId('billing-featuring-actions').getByRole('button')).toHaveCount(0);

		const statusAfterPurchase = await page.request.get('/api/billing/status');
		const statusBody = (await statusAfterPurchase.json()) as {
			data: { featuring: { active: boolean } };
		};
		expect(statusBody.data.featuring.active).toBe(true);

		await page.request.post('/api/dev/billing-seed-lifecycle', {
			data: {
				state: 'paid_listed',
				currentPeriodEndsAt: '2026-08-01T00:00:00.000Z',
				paymentMethod: false
			}
		});

		const tickToGrace = await page.request.post('/api/dev/billing-lifecycle-tick', {
			data: { now: '2026-09-05T00:00:00.000Z' }
		});
		expect(tickToGrace.ok(), await tickToGrace.text()).toBeTruthy();

		const statusAfterGrace = await page.request.get('/api/billing/status');
		const graceBody = (await statusAfterGrace.json()) as {
			data: { state: string; featuring: { active: boolean } };
		};
		expect(graceBody.data.state).toBe('grace');
		expect(graceBody.data.featuring.active).toBe(false);
	});
});
