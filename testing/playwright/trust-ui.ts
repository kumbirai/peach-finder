import { expect, type Page } from '@playwright/test';
import { REPORT_REASON_OPTIONS, type ReportReasonValue } from '../../src/lib/safety/report-flow';

export async function fileProfileReportViaUi(
	page: Page,
	providerProfileId: string,
	reason: ReportReasonValue,
	freeText?: string
): Promise<string> {
	await page.goto(`/provider/${providerProfileId}/report`);
	await expect(page.getByTestId('report-reason-form')).toBeVisible();
	const label = REPORT_REASON_OPTIONS.find((option) => option.value === reason)?.label;
	expect(label).toBeTruthy();
	await page.getByRole('radio', { name: label! }).check();
	if (freeText) {
		await page.getByTestId('report-free-text').fill(freeText);
	}
	const reportResponse = page.waitForResponse(
		(res) => res.url().includes('/api/trust/reports') && res.request().method() === 'POST'
	);
	await page.getByRole('button', { name: 'Submit report' }).click();
	const response = await reportResponse;
	expect(response.status()).toBe(201);
	const body = (await response.json()) as { data: { reportId: string } };
	await expect(page.getByText(/report submitted/i)).toBeVisible({ timeout: 15_000 });
	return body.data.reportId;
}

export async function confirmBlockOnProviderBlockPage(
	page: Page,
	providerProfileId: string
): Promise<void> {
	await page.goto(`/provider/${providerProfileId}/block`);
	await page.getByRole('button', { name: 'Confirm block' }).click();
	await expect(page.getByText(/is blocked/i)).toBeVisible({ timeout: 15_000 });
}

export async function blockViaThreadSafetyPanel(
	page: Page,
	blockLinkName: RegExp = /^Block /
): Promise<void> {
	await page.getByTestId('thread-safety-toggle').click();
	const panel = page.getByTestId('thread-safety-panel');
	await panel.getByRole('button', { name: blockLinkName }).click();
	await expect(panel.getByRole('button', { name: 'Confirm block' })).toBeVisible();
	const blockDone = page.waitForResponse(
		(res) => res.url().includes('/api/trust/blocks') && res.request().method() === 'POST'
	);
	await panel.getByRole('button', { name: 'Confirm block' }).click();
	expect((await blockDone).ok()).toBeTruthy();
	await expect(panel).toContainText(/Blocked/);
}

export async function unblockViaProfile(page: Page, blockedUserId: string): Promise<void> {
	await page.goto('/profile');
	const row = page.getByTestId(`unblock-${blockedUserId}`);
	await expect(row).toBeVisible({ timeout: 15_000 });
	const unblockDone = page.waitForResponse(
		(res) =>
			res.url().includes(`/api/trust/blocks/${blockedUserId}`) &&
			res.request().method() === 'DELETE'
	);
	await row.getByRole('button', { name: 'Unblock' }).click();
	expect((await unblockDone).ok()).toBeTruthy();
	await expect(page.getByTestId('blocked-people-empty')).toBeVisible({ timeout: 15_000 });
}

/** Clears every blocked person listed on the account page. */
export async function unblockEveryoneOnProfile(page: Page): Promise<void> {
	await page.goto('/profile');
	const unblockButtons = page.getByRole('button', { name: 'Unblock' });
	while ((await unblockButtons.count()) > 0) {
		await unblockButtons.first().click();
		await page.waitForTimeout(300);
	}
}

/** Best-effort: clears blocks listed on each signed-in user's account page. */
export async function ensurePairUnblockedViaProfile(pageA: Page, pageB: Page): Promise<void> {
	await unblockEveryoneOnProfile(pageA);
	await unblockEveryoneOnProfile(pageB);
}
