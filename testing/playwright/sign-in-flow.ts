import { expect, type Page } from '@playwright/test';

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Signs in when anonymous; no-ops when the session is already on `returnTo`. */
export async function completeSignInIfNeeded(
	page: Page,
	email: string,
	password: string,
	returnTo: string
): Promise<void> {
	await page.goto(`/sign-in?flow=sign-in&returnTo=${encodeURIComponent(returnTo)}`);
	const returnPath = new URL(returnTo, 'http://localhost').pathname;
	await page.waitForURL(new RegExp(`/sign-in|${escapeRegExp(returnPath)}`), { timeout: 15_000 });
	if (!page.url().includes('/sign-in')) return;

	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page).toHaveURL(new RegExp(escapeRegExp(returnPath)), { timeout: 15_000 });
}
