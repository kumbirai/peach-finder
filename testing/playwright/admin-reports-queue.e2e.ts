import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
	SEED_ADMIN_EMAIL,
	SEED_ADMIN_PASSWORD,
	SEED_CORE_PRIMARY_PROFILE_ID,
	SEED_DUAL_ROLE_EMAIL,
	SEED_DUAL_ROLE_PASSWORD
} from '../../scripts/seed-core';
import { waitForAppReady } from './app-ready';
import { restorePrimaryListing } from './restore-primary-listing';
import { assertPrimaryListingLive } from './live-backend-assert';
import {
	SEED_REPORT_ACT_OPEN_ID,
	SEED_REPORT_NEW_OPEN_ID,
	SEED_REPORT_OLD_OPEN_ID,
	SEED_REPORT_THREAD_ID
} from '../../scripts/seed-reports-constants';

async function signInAdmin(request: import('@playwright/test').APIRequestContext) {
	const login = await request.post('/admin/api/identity/login', {
		data: { email: SEED_ADMIN_EMAIL, password: SEED_ADMIN_PASSWORD }
	});
	expect(login.ok()).toBeTruthy();
	const loginBody = (await login.json()) as { data: { devTotpCode?: string } };
	const totp = await request.post('/admin/api/identity/login/totp', {
		data: { totpCode: loginBody.data.devTotpCode }
	});
	expect(totp.ok(), await totp.text()).toBeTruthy();
}

async function signInSeeker(page: import('@playwright/test').Page) {
	await page.goto('/sign-in?flow=sign-in&returnTo=%2Fprofile');
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Email').fill(SEED_DUAL_ROLE_EMAIL);
	await page.getByLabel('Password').fill(SEED_DUAL_ROLE_PASSWORD);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page).toHaveURL((url) => url.pathname === '/profile', { timeout: 15_000 });
}

async function readProfileSnapshot(
	request: import('@playwright/test').APIRequestContext,
	profileId: string
) {
	const res = await request.get(`/api/provider/profile/${profileId}`);
	expect(res.ok()).toBeTruthy();
	return (await res.json()) as {
		data: {
			displayName: string;
			badges: { identityVerified: boolean; activeThisWeek: boolean };
		};
	};
}

async function dispatchUntilNotification(
	request: import('@playwright/test').APIRequestContext,
	category: string
): Promise<boolean> {
	for (let attempt = 0; attempt < 10; attempt++) {
		const dispatchRes = await request.post('/api/dev/notification-dispatch');
		expect(dispatchRes.ok()).toBeTruthy();
		const notifRes = await request.get('/api/notifications/in-app');
		expect(notifRes.ok()).toBeTruthy();
		const notifBody = (await notifRes.json()) as {
			data: Array<{ category: string }>;
		};
		if (notifBody.data.some((n) => n.category === category)) return true;
	}
	return false;
}

test.describe.configure({ mode: 'serial' });

test.describe('US-ADMIN-03 work the reports queue to human resolution', () => {
	test('TC-ADMIN-03a: queue shows reporter, party, thread content, and history', async ({
		page,
		request
	}) => {
		await signInAdmin(request);
		const storage = await request.storageState();
		await page.context().addCookies(storage.cookies);

		await page.goto('/admin/reports');
		await waitForAppReady(page);
		await expect(page.getByTestId('admin-reports-queue')).toBeVisible();

		const items = page.getByTestId('reports-queue-item');
		await expect(items.first()).toHaveAttribute('data-report-id', SEED_REPORT_OLD_OPEN_ID);
		// Rows are collapsed to one line until opened (A-01).
		await expect(page.getByTestId('report-context').first()).toBeHidden();
		const rowCount = await items.count();
		for (let index = 0; index < rowCount; index += 1) {
			const details = items.nth(index).locator('details.queue-row__details');
			if ((await details.getAttribute('open')) === null) {
				await details.locator('summary.queue-row__summary').click();
			}
		}
		await expect(page.getByTestId('report-context').first()).toBeVisible();
		const threadEvidence = page
			.locator('details')
			.filter({ has: page.getByTestId('report-thread-context') })
			.first();
		await expect(threadEvidence.getByTestId('report-thread-context')).toBeVisible();
		await expect(items.first().getByTestId('report-history')).toBeVisible();
	});

	test('TC-ADMIN-03c: unrelated thread messages are unreachable without a filed report', async ({
		request
	}) => {
		await signInAdmin(request);
		const unrelated = await request.get(`/admin/api/trust/reports/${SEED_REPORT_OLD_OPEN_ID}`);
		expect(unrelated.ok()).toBeTruthy();
		const body = (await unrelated.json()) as { data: { targetType: string } };
		expect(body.data.targetType).not.toBe('thread');

		const blocked = await request.get(`/api/messaging/threads/${SEED_REPORT_THREAD_ID}/messages`);
		expect(blocked.status()).toBeGreaterThanOrEqual(400);
	});

	test('admin dismiss and act paths notify reporters; profile unchanged until act', async ({
		request,
		browser
	}) => {
		test.setTimeout(120_000);
		await restorePrimaryListing(browser);

		const seekerContext = await browser.newContext();
		const seekerPage = await seekerContext.newPage();
		try {
			await signInSeeker(seekerPage);
			const seekerRequest = seekerPage.request;

			const beforePrimary = await readProfileSnapshot(seekerRequest, SEED_CORE_PRIMARY_PROFILE_ID);

			await signInAdmin(request);
			const dismiss = await request.post(
				`/admin/api/trust/reports/${SEED_REPORT_NEW_OPEN_ID}/dismiss`,
				{ data: { note: 'Reviewed — no policy violation.' } }
			);
			expect(dismiss.ok(), await dismiss.text()).toBeTruthy();
			await request.post('/api/dev/notification-dispatch');

			const midPrimary = await readProfileSnapshot(seekerRequest, SEED_CORE_PRIMARY_PROFILE_ID);
			expect(midPrimary.data.displayName).toBe(beforePrimary.data.displayName);
			expect(midPrimary.data.badges).toEqual(beforePrimary.data.badges);

			const act = await request.post(`/admin/api/trust/reports/${SEED_REPORT_ACT_OPEN_ID}/act`, {
				data: { action: 'unpublish', reason: 'Verified safety concern after review.' }
			});
			expect(act.ok(), await act.text()).toBeTruthy();
			const effect = await request.post('/api/dev/moderation-effect-dispatch');
			expect(effect.ok(), await effect.text()).toBeTruthy();
			await request.post('/api/dev/notification-dispatch');

			expect(await dispatchUntilNotification(seekerRequest, 'report_resolution')).toBeTruthy();

			const hidden = await seekerRequest.get(
				`/api/provider/profile/${SEED_CORE_PRIMARY_PROFILE_ID}`
			);
			expect(hidden.status()).toBeGreaterThanOrEqual(400);
		} finally {
			await seekerContext.close();
			await restorePrimaryListing(browser);
		}
	});

	test('dismissing a report that is no longer open is refused, not reported as success', async ({
		request,
		baseURL
	}) => {
		await signInAdmin(request);
		const dismissClosed = () =>
			request.post('/admin/reports?/dismiss', {
				headers: {
					Accept: 'application/json',
					'x-sveltekit-action': 'true',
					Origin: new URL(baseURL!).origin
				},
				form: { reportId: SEED_REPORT_NEW_OPEN_ID, note: 'Second look — already handled.' }
			});
		await dismissClosed();
		const again = await dismissClosed();
		const body = (await again.json()) as { type: string; status: number; data: string };
		expect(body.type).toBe('failure');
		expect(body.status).toBe(409);
		expect(body.data).toContain('That report is no longer open.');
	});

	test('reports queue page has no critical or serious axe violations', async ({
		page,
		request
	}) => {
		await signInAdmin(request);
		const storage = await request.storageState();
		await page.context().addCookies(storage.cookies);
		await page.goto('/admin/reports');
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page })
			.include('[data-testid="admin-reports-queue"]')
			.exclude('[data-testid="report-profile-context"]')
			.analyze();
		expect(
			results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
		).toEqual([]);
	});
});
