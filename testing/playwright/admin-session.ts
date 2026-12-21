import { expect, type Page } from '@playwright/test';
import { SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD } from '../../scripts/seed-core';
import { waitForAppReady } from './app-ready';

export async function signInAdminViaLoginForm(
	page: Page,
	input: { email?: string; password?: string; returnTo?: string } = {}
): Promise<void> {
	const email = input.email ?? SEED_ADMIN_EMAIL;
	const password = input.password ?? SEED_ADMIN_PASSWORD;
	const returnTo = input.returnTo ?? '/admin';
	await page.goto(`/admin/login?returnTo=${encodeURIComponent(returnTo)}`);
	await waitForAppReady(page);
	await expect(page.getByRole('heading', { name: 'Admin sign in' })).toBeVisible();
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);

	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page.locator('input[name="totpCode"]')).toBeVisible({ timeout: 15_000 });

	const totp = await page.request.get(
		`/api/dev/admin-totp-code?email=${encodeURIComponent(email)}`
	);
	expect(totp.ok(), await totp.text()).toBeTruthy();
	const { code } = (await totp.json()) as { code: string };
	expect(code.length).toBeGreaterThan(0);

	const signedIn = (url: URL) => url.pathname + url.search === returnTo;
	// A complete authenticator code submits itself. The Verify button then
	// disables and leaves the document, so a click on it waits out the test.
	const arrived = page.waitForURL(signedIn, { timeout: 15_000 });
	await page.locator('input[name="totpCode"]').fill(code);
	await arrived;
}

/** Records an unpublish moderation action through the admin console form (not the moderation API). */
export async function unpublishProviderViaModerationPanel(
	page: Page,
	input: { providerProfileId: string; reason: string }
): Promise<void> {
	const { providerProfileId, reason } = input;
	await page.goto('/admin/moderation');
	await waitForAppReady(page);
	await expect(page.getByTestId('admin-moderation-panel')).toBeVisible();
	await page.getByLabel('Action').selectOption('unpublish');
	await page.getByLabel('Provider profile ID').fill(providerProfileId);
	await page.getByRole('button', { name: 'Look up this ID' }).click();
	await expect(page.getByTestId('moderation-target-preview')).toBeVisible({ timeout: 15_000 });
	await page.getByLabel('Reason').fill(reason);
	await page.getByRole('button', { name: 'Record action' }).click();
	await expect(page.getByTestId('moderation-confirm')).toBeVisible();
	await page.getByRole('button', { name: /Confirm Unpublish/i }).click();
	await expect(page.getByTestId('moderation-confirm')).toHaveCount(0, { timeout: 15_000 });
}
