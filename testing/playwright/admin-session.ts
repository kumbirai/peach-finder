import { expect, type Page } from '@playwright/test';
import { SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD } from '../../scripts/seed-core';

export async function signInAdminViaLoginForm(
	page: Page,
	input: { email?: string; password?: string; returnTo?: string } = {}
): Promise<void> {
	const email = input.email ?? SEED_ADMIN_EMAIL;
	const password = input.password ?? SEED_ADMIN_PASSWORD;
	const returnTo = input.returnTo ?? '/admin';
	await page.goto(`/admin/login?returnTo=${encodeURIComponent(returnTo)}`);
	await expect(page.getByRole('heading', { name: 'Admin sign in' })).toBeVisible();
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);

	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page.locator('input[name="totpCode"]')).toBeVisible();

	const totp = await page.request.get(
		`/api/dev/admin-totp-code?email=${encodeURIComponent(email)}`
	);
	expect(totp.ok(), await totp.text()).toBeTruthy();
	const { code } = (await totp.json()) as { code: string };
	expect(code.length).toBeGreaterThan(0);

	await page.locator('input[name="totpCode"]').fill(code);
	await page.getByRole('button', { name: 'Verify' }).click();
	await expect(page).toHaveURL((url) => url.pathname + url.search === returnTo);
}
