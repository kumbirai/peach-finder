import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import {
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
import { signInAdminViaLoginForm } from './admin-session';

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
		page
	}) => {
		await signInAdminViaLoginForm(page);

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
		page
	}) => {
		await signInAdminViaLoginForm(page);
		const unrelated = await page.request.get(`/admin/api/trust/reports/${SEED_REPORT_OLD_OPEN_ID}`);
		expect(unrelated.ok()).toBeTruthy();
		const body = (await unrelated.json()) as { data: { targetType: string } };
		expect(body.data.targetType).not.toBe('thread');

		const blocked = await page.request.get(
			`/api/messaging/threads/${SEED_REPORT_THREAD_ID}/messages`
		);
		expect(blocked.status()).toBeGreaterThanOrEqual(400);
	});

	test('admin dismiss and act paths notify reporters; profile unchanged until act', async ({
		browser,
		request
	}) => {
		test.setTimeout(120_000);
		const reseedReports = await request.post('/api/dev/reseed-reports');
		expect(reseedReports.ok(), await reseedReports.text()).toBeTruthy();
		await restorePrimaryListing(browser);

		const adminContext = await browser.newContext();
		const adminPage = await adminContext.newPage();
		const seekerContext = await browser.newContext();
		const seekerPage = await seekerContext.newPage();
		try {
			await signInSeeker(seekerPage);
			const seekerRequest = seekerPage.request;

			const beforePrimary = await readProfileSnapshot(seekerRequest, SEED_CORE_PRIMARY_PROFILE_ID);

			await signInAdminViaLoginForm(adminPage);
			const request = adminPage.request;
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
			await adminContext.close();
			await seekerContext.close();
			await restorePrimaryListing(browser);
		}
	});

	test('dismissing a report that is no longer open is refused, not reported as success', async ({
		page,
		baseURL
	}) => {
		await signInAdminViaLoginForm(page);
		const dismissClosed = () =>
			page.request.post('/admin/reports?/dismiss', {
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

	test('bulk dismiss closes every open report in the selected case, once', async ({
		page,
		request,
		baseURL
	}) => {
		const reseedReports = await request.post('/api/dev/reseed-reports');
		expect(reseedReports.ok(), await reseedReports.text()).toBeTruthy();
		const postAction = (action: string, form: Record<string, string>) =>
			page.request.post(`/admin/reports?/${action}`, {
				headers: {
					Accept: 'application/json',
					'x-sveltekit-action': 'true',
					Origin: new URL(baseURL!).origin
				},
				form
			});
		try {
			await signInAdminViaLoginForm(page);
			await page.goto('/admin/reports');
			await waitForAppReady(page);
			const row = page.locator(
				`[data-testid="reports-queue-item"][data-report-id="${SEED_REPORT_OLD_OPEN_ID}"]`
			);
			// The case groups every open report on this profile, including ones earlier specs filed.
			const openText = await row
				.getByText(/\d+ open/)
				.first()
				.textContent();
			const openCount = Number(/(\d+) open/.exec(openText ?? '')?.[1]);
			expect(openCount).toBeGreaterThanOrEqual(3);
			expect(openText).toMatch(/Severity \d+ · /);
			await row.getByLabel('Select case for dismissal').check();
			await page
				.getByLabel('Dismissal reason for selected cases')
				.fill('Reviewed in bulk — no policy violation.');
			await page.getByRole('button', { name: 'Review dismissal' }).click();
			await expect(page.getByText('Dismiss all open reports in 1 selected case?')).toBeVisible();
			await page.getByRole('button', { name: 'Confirm dismissal' }).click();
			await expect(
				page.getByText(`Dismissed ${openCount} reports.`, { exact: true })
			).toBeVisible();
			await expect(row).toHaveCount(0);

			// Every seeded member of the case is now closed: a single dismiss is refused.
			for (const reportId of [
				SEED_REPORT_OLD_OPEN_ID,
				SEED_REPORT_NEW_OPEN_ID,
				SEED_REPORT_ACT_OPEN_ID
			]) {
				const single = await postAction('dismiss', { reportId, note: 'Second look.' });
				const singleBody = (await single.json()) as { type: string; status: number };
				expect(singleBody, reportId).toMatchObject({ type: 'failure', status: 409 });
			}

			// Replaying the same selection dismisses nothing further.
			const replay = await postAction('bulkDismiss', {
				reportId: SEED_REPORT_OLD_OPEN_ID,
				note: 'Second pass.'
			});
			const replayBody = (await replay.json()) as { type: string; data: string };
			expect(replayBody.type).toBe('success');
			expect(replayBody.data).toContain('Selected reports are no longer open.');
		} finally {
			const restore = await request.post('/api/dev/reseed-reports');
			expect(restore.ok(), await restore.text()).toBeTruthy();
		}
	});

	test('reports queue page has no critical or serious axe violations', async ({ page }) => {
		await signInAdminViaLoginForm(page);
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
