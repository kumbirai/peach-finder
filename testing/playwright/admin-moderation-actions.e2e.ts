import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { waitForAppReady } from './app-ready';
import { SEED_CORE_PRIMARY_PROFILE_ID } from '../../scripts/seed-core';
import { signInAdminViaLoginForm, unpublishProviderViaModerationPanel } from './admin-session';
import { fileProfileReportViaUi } from './trust-ui';
import { assertPrimaryListingLive, assertSearchContainsProfile } from './live-backend-assert';
import { restorePrimaryListing, signInPrimaryProvider } from './restore-primary-listing';
import { registerAndVerifySeeker } from './seeker-session';
import {
	SEED_REPORT_ACT_OPEN_ID,
	SEED_REPORT_DISMISSED_ID,
	SEED_REPORT_NEW_OPEN_ID,
	SEED_REPORT_OLD_OPEN_ID,
	SEED_REPORT_THREAD_OPEN_ID
} from '../../scripts/seed-reports-constants';

const SEEDED_REPORT_IDS = new Set([
	SEED_REPORT_OLD_OPEN_ID,
	SEED_REPORT_NEW_OPEN_ID,
	SEED_REPORT_THREAD_OPEN_ID,
	SEED_REPORT_ACT_OPEN_ID,
	SEED_REPORT_DISMISSED_ID
]);

async function dispatchUntilNotification(
	request: import('@playwright/test').APIRequestContext,
	category: string
): Promise<boolean> {
	for (let attempt = 0; attempt < 24; attempt++) {
		if (attempt % 4 === 0) {
			const effect = await request.post('/api/dev/moderation-effect-dispatch');
			expect(effect.ok(), await effect.text()).toBeTruthy();
		}
		const dispatchRes = await request.post('/api/dev/notification-dispatch');
		expect(dispatchRes.ok()).toBeTruthy();
		const notifRes = await request.get('/api/notifications/in-app');
		expect(notifRes.ok()).toBeTruthy();
		const notifBody = (await notifRes.json()) as {
			data: Array<{ category: string }>;
		};
		if (notifBody.data.some((n) => n.category === category)) return true;
		await new Promise((resolve) => setTimeout(resolve, 500));
	}
	return false;
}

test.describe('US-ADMIN-04 the only hands that take content down', () => {
	test('TC-ADMIN-04a: moderation panel blocks action without a reason', async ({
		page,
		request
	}) => {
		await signInAdminViaLoginForm(page, { returnTo: '/admin/moderation' });

		await page.goto('/admin/moderation');
		await waitForAppReady(page);
		await expect(page.getByTestId('admin-moderation-panel')).toBeVisible();

		await page.getByLabel('Provider profile ID').fill(SEED_CORE_PRIMARY_PROFILE_ID);
		await page.getByLabel('Reason').fill('   ');
		await expect(page.getByRole('button', { name: 'Record action' })).toBeDisabled();

		const stillLive = await request.get(`/api/provider/profile/${SEED_CORE_PRIMARY_PROFILE_ID}`);
		expect(stillLive.ok()).toBeTruthy();
		await assertSearchContainsProfile(request, SEED_CORE_PRIMARY_PROFILE_ID, '?q=deep+tissue');
	});

	test('moderation panel refuses an unknown ID and never confirms on a stale preview', async ({
		page
	}) => {
		await signInAdminViaLoginForm(page, { returnTo: '/admin/moderation' });

		await page.goto('/admin/moderation');
		await waitForAppReady(page);

		const unknownId = '01900000-0000-7000-8000-00000000dead';
		await page.getByLabel('Provider profile ID').fill(unknownId);
		await page.getByLabel('Reason').fill('Checking an ID that does not exist.');
		await page.getByRole('button', { name: 'Look up this ID' }).click();
		await expect(page.getByText('No provider profile matches this ID.')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Record action' })).toBeDisabled();
		await expect(page.getByTestId('moderation-confirm')).toHaveCount(0);

		const missingReview = await page.request.get(
			`/admin/api/trust/moderation/preview?action=remove_review&targetId=${unknownId}`
		);
		expect(missingReview.status()).toBe(404);

		await page.getByLabel('Provider profile ID').fill(SEED_CORE_PRIMARY_PROFILE_ID);
		await page.getByRole('button', { name: 'Look up this ID' }).click();
		await expect(page.getByTestId('moderation-target-preview')).toBeVisible();
		await page.getByRole('button', { name: 'Record action' }).click();
		await expect(page.getByTestId('moderation-confirm')).toBeVisible();

		await page.getByLabel('Action').selectOption('suspend');
		await expect(page.getByTestId('moderation-target-preview')).toHaveCount(0);
		await expect(page.getByTestId('moderation-confirm')).toHaveCount(0);

		await page.getByLabel('Action').selectOption('unpublish');
		await page.getByLabel('Provider profile ID').fill(unknownId);
		await page.getByRole('button', { name: 'Look up this ID' }).click();
		await expect(page.getByText('No provider profile matches this ID.')).toBeVisible();
		await expect(page.getByTestId('moderation-confirm')).toHaveCount(0);

		await assertSearchContainsProfile(page.request, SEED_CORE_PRIMARY_PROFILE_ID, '?q=deep+tissue');
	});

	test('TC-ADMIN-04b: unpublish via moderation panel notifies provider after dispatch', async ({
		page,
		browser
	}) => {
		test.setTimeout(90_000);
		await restorePrimaryListing(browser);

		await signInAdminViaLoginForm(page);
		const liveBefore = await page.request.get(
			`/api/provider/profile/${SEED_CORE_PRIMARY_PROFILE_ID}`
		);
		expect(liveBefore.ok()).toBeTruthy();

		await unpublishProviderViaModerationPanel(page, {
			providerProfileId: SEED_CORE_PRIMARY_PROFILE_ID,
			reason: 'Verified policy concern from moderation panel.'
		});

		const effect = await page.request.post('/api/dev/moderation-effect-dispatch');
		expect(effect.ok(), await effect.text()).toBeTruthy();

		const publicContext = await browser.newContext();
		const publicPage = await publicContext.newPage();
		const hidden = await publicPage.request.get(
			`/api/provider/profile/${SEED_CORE_PRIMARY_PROFILE_ID}`
		);
		expect(hidden.status()).toBeGreaterThanOrEqual(400);
		const searchAfter = await publicPage.request.get('/api/discovery/search?q=deep+tissue');
		const searchBody = (await searchAfter.json()) as {
			data: Array<{ providerProfileId: string }>;
		};
		expect(searchBody.data.map((card) => card.providerProfileId)).not.toContain(
			SEED_CORE_PRIMARY_PROFILE_ID
		);
		await publicContext.close();

		const providerContext = await browser.newContext();
		const providerPage = await providerContext.newPage();
		try {
			await signInPrimaryProvider(providerPage);
			expect(
				await dispatchUntilNotification(providerPage.request, 'moderation_outcome')
			).toBeTruthy();
			await providerPage.goto('/profile');
			await expect(
				providerPage.locator('[data-notification-category="moderation_outcome"]').first()
			).toBeVisible({ timeout: 15_000 });
		} finally {
			await providerPage.goto('/provider/dashboard');
			await providerPage.getByRole('button', { name: 'Republish profile' }).click();
			await expect(providerPage.getByRole('heading', { name: 'Your dashboard' })).toBeVisible({
				timeout: 15_000
			});
			await providerContext.close();
			await restorePrimaryListing(browser);
		}

		await page.goto('/admin/moderation');
		await expect(page.getByTestId('admin-moderation-panel')).toBeVisible();
	});

	test('reports queue exposes the moderation action picker', async ({ page, browser }) => {
		test.setTimeout(120_000);
		await restorePrimaryListing(browser);

		const seekerContext = await browser.newContext();
		const seekerPage = await seekerContext.newPage();
		const email = `picker-act-${Date.now()}@example.com`;
		await registerAndVerifySeeker(
			seekerPage,
			seekerPage.request,
			email,
			'password123',
			'Picker Act Seeker'
		);

		const filedReportId = await fileProfileReportViaUi(
			seekerPage,
			SEED_CORE_PRIMARY_PROFILE_ID,
			'spam_scam'
		);
		expect(filedReportId).toBeTruthy();
		expect(SEEDED_REPORT_IDS.has(filedReportId)).toBe(false);
		await seekerContext.close();

		await signInAdminViaLoginForm(page);

		await page.goto(`/admin/reports?act=${SEED_REPORT_OLD_OPEN_ID}`);
		await waitForAppReady(page);
		const seedRow = page.locator(`[data-report-id="${SEED_REPORT_OLD_OPEN_ID}"]`);
		await expect(seedRow).toBeVisible();
		await expect(seedRow.getByTestId('moderation-action-picker')).toBeVisible();
		await expect(seedRow.getByTestId('moderation-action-note')).toContainText(
			'Choose what happens to the reported party'
		);

		const detail = await page.request.get(`/admin/api/trust/reports/${SEED_REPORT_OLD_OPEN_ID}`);
		expect(detail.ok()).toBeTruthy();
		const detailBody = (await detail.json()) as { data: { reportId: string } };
		expect(detailBody.data.reportId).toBe(SEED_REPORT_OLD_OPEN_ID);
		await expect(seedRow).toBeVisible();
		await seedRow.getByRole('link', { name: 'Cancel' }).click();

		await page.goto(`/admin/reports?act=${filedReportId}`);
		await waitForAppReady(page);
		const actRow = page.locator(`[data-report-id="${filedReportId}"]`);
		await expect(actRow.getByTestId('moderation-action-picker')).toBeVisible();
		await actRow.getByLabel('Action reason').fill('Verified policy concern from reports picker.');
		await actRow.getByLabel('Action', { exact: true }).selectOption('unpublish');
		await actRow.getByRole('button', { name: 'Confirm Unpublish profile' }).click();
		await expect(actRow).toHaveCount(0, { timeout: 15_000 });

		const acted = await page.request.get(`/admin/api/trust/reports/${filedReportId}`);
		expect(acted.ok()).toBeTruthy();
		const actedBody = (await acted.json()) as { data: { reportId: string } };
		expect(actedBody.data.reportId).toBe(filedReportId);
		const openQueue = await page.request.get('/admin/api/trust/reports/queue');
		expect(openQueue.ok()).toBeTruthy();
		const openBody = (await openQueue.json()) as {
			data: { queue: Array<{ reportId: string }> };
		};
		expect(openBody.data.queue.some((item) => item.reportId === filedReportId)).toBe(false);

		const effect = await page.request.post('/api/dev/moderation-effect-dispatch');
		expect(effect.ok(), await effect.text()).toBeTruthy();

		const publicContext = await browser.newContext();
		const publicPage = await publicContext.newPage();
		const hidden = await publicPage.request.get(
			`/api/provider/profile/${SEED_CORE_PRIMARY_PROFILE_ID}`
		);
		expect(hidden.status()).toBeGreaterThanOrEqual(400);
		await publicContext.close();

		await restorePrimaryListing(browser);
		await expect
			.poll(async () => {
				const restoredContext = await browser.newContext();
				const restoredPage = await restoredContext.newPage();
				const restored = await restoredPage.request.get(
					`/api/provider/profile/${SEED_CORE_PRIMARY_PROFILE_ID}`
				);
				const status = restored.status();
				await restoredContext.close();
				return status;
			})
			.toBe(200);
	});

	test('moderation panel has no critical or serious axe violations', async ({ page }) => {
		await signInAdminViaLoginForm(page, { returnTo: '/admin/moderation' });

		await page.goto('/admin/moderation');
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
			.analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
