import type { APIRequestContext } from '@playwright/test';
import { expect, test } from './e2e-fixtures';
import {
	SEED_ADMIN_EMAIL,
	SEED_ADMIN_PASSWORD,
	SEED_DUAL_ROLE_EMAIL,
	SEED_DUAL_ROLE_PASSWORD
} from '../../scripts/seed-core';
import { signInAdminViaLoginForm } from './admin-session';
import { waitForAppReady } from './app-ready';

/**
 * TC-ADMIN-09i: the Payments console (/admin/billing) and its actions are reachable only with an
 * admin session that completed TOTP. Every POST carries the app's own Origin, so a refusal comes
 * from the admin gate and not from cross-site form protection; a TOTP-verified admin is the
 * positive control that the same request otherwise reaches the action.
 */

const NONEXISTENT_LINE = '01900000-0000-7000-8000-00000000f00d';

function dismissAction(request: APIRequestContext, origin: string) {
	return request.post('/admin/billing?/dismiss', {
		headers: { origin, 'x-sveltekit-action': 'true', accept: 'application/json' },
		form: { lineId: NONEXISTENT_LINE, note: 'Access check' }
	});
}

test.describe('TC-ADMIN-09i admin Payments console access', () => {
	test('a guest is sent to admin sign-in and cannot run an action', async ({
		page,
		request,
		baseURL
	}) => {
		await page.goto('/admin/billing');
		await expect(page).toHaveURL(/\/admin\/login\?returnTo=%2Fadmin%2Fbilling/);
		expect((await dismissAction(request, baseURL!)).status()).toBe(401);
	});

	test('a provider session is refused', async ({ page, baseURL }) => {
		await page.goto('/sign-in?flow=sign-in&returnTo=/provider/billing');
		await page.locator('form[data-form-ready="true"]').waitFor();
		await page.getByLabel('Email').fill(SEED_DUAL_ROLE_EMAIL);
		await page.getByLabel('Password').fill(SEED_DUAL_ROLE_PASSWORD);
		await page.getByRole('button', { name: 'Sign in' }).click();
		await expect(page).toHaveURL((url) => url.pathname === '/provider/billing');

		await page.goto('/admin/billing');
		await expect(page).toHaveURL(/\/profile\?access=denied/);
		expect((await dismissAction(page.request, baseURL!)).status()).toBe(403);
	});

	test('a password without TOTP is not an admin session', async ({ page, baseURL }) => {
		await page.goto('/admin/login?returnTo=%2Fadmin%2Fbilling');
		await waitForAppReady(page);
		await page.getByLabel('Email').fill(SEED_ADMIN_EMAIL);
		await page.getByLabel('Password').fill(SEED_ADMIN_PASSWORD);
		await page.getByRole('button', { name: 'Continue' }).click();
		await expect(page.locator('input[name="totpCode"]')).toBeVisible({ timeout: 15_000 });

		await page.goto('/admin/billing');
		await expect(page).toHaveURL(/\/admin\/login\?returnTo=%2Fadmin%2Fbilling/);
		expect((await dismissAction(page.request, baseURL!)).status()).toBe(401);
	});

	test('an admin who completed TOTP reaches the action (positive control)', async ({
		page,
		baseURL
	}) => {
		await signInAdminViaLoginForm(page, { returnTo: '/admin/billing' });
		await expect(page.getByTestId('admin-billing-page')).toBeVisible();

		// The action itself ran: it reports the unknown statement line as an action failure (SvelteKit
		// sends the failure's status as the HTTP status), not the gate's 401/403.
		const response = await dismissAction(page.request, baseURL!);
		expect(response.status()).toBe(404);
		const body = (await response.json()) as { type: string; status: number };
		expect(body).toMatchObject({ type: 'failure', status: 404 });
	});
});
