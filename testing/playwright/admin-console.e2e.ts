import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { signInAdminViaLoginForm } from './admin-session';
import { waitForAppReady } from './app-ready';
import { assertPrimaryListingLive } from './live-backend-assert';

const ADMIN_EMAIL = 'admin@example.com';
const ADMIN_PASSWORD = 'adminpass123';

async function signInAdmin(page: import('@playwright/test').Page) {
	await signInAdminViaLoginForm(page);
	await page.goto('/admin');
	await expect(page.getByRole('navigation', { name: 'Admin console sections' })).toBeVisible();
}

test.describe('US-ADMIN-01 hardened admin console', () => {
	test('TC-ADMIN-01a: protected admin pages offer sign-in while APIs reject guests', async ({
		page,
		request
	}) => {
		await page.goto('/admin/config');
		await expect(page).toHaveURL(
			(url) =>
				url.pathname === '/admin/login' && url.searchParams.get('returnTo') === '/admin/config'
		);
		await expect(page.getByRole('heading', { name: 'Admin sign in' })).toBeVisible();
		const res = await request.get('/admin/api/platform/config');
		expect(res.status()).toBe(401);
	});

	test('TC-ADMIN-01a: enrollment gate blocks password-only access', async ({ request }) => {
		const login = await request.post('/admin/api/identity/login', {
			data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }
		});
		expect(login.ok()).toBeTruthy();
		const payload = (await login.json()) as { data: { step: string } };
		expect(payload.data.step).toBe('totp');

		const blocked = await request.post('/admin/api/identity/login/totp', {
			data: { totpCode: '000000' }
		});
		expect([403, 429]).toContain(blocked.status());
	});

	test('TC-ADMIN-VIS-01: admin strip uses Ink within the console only', async ({ page }) => {
		await page.goto('/');
		await expect(page.locator('[data-admin-ink-strip]')).toHaveCount(0);

		await signInAdmin(page);
		const strip = page.locator('[data-admin-ink-strip]');
		await expect(strip).toBeVisible();
		const background = await strip.evaluate((el) => getComputedStyle(el).backgroundColor);
		expect(background).toBe('rgb(73, 39, 57)');
	});

	test('admin console exposes section navigation after sign-in', async ({ page, request }) => {
		// Earlier specs decide the SQL-seeded identity cases; restore the queue fixture this test reads.
		const reseed = await request.post('/api/dev/reseed-verification');
		expect(reseed.ok(), await reseed.text()).toBeTruthy();
		await signInAdmin(page);
		const nav = page.getByRole('navigation', { name: 'Admin console sections' });
		await expect(nav.getByRole('link', { name: 'Identity queue' })).toBeVisible();
		await expect(nav.getByRole('link', { name: 'Reports queue' })).toBeVisible();
		await expect(nav.getByRole('link', { name: 'Accounts' })).toBeVisible();
		await expect(nav.getByRole('link', { name: 'Platform config' })).toBeVisible();
		await expect(nav.getByRole('link', { name: 'Audit log' })).toBeVisible();
		await expect(page.getByTestId('admin-ops-dashboard')).toBeVisible();
		await nav.getByRole('link', { name: 'Identity queue' }).click();
		await expect(page).toHaveURL(/\/admin\/identity/, { timeout: 15_000 });
		await expect(page.getByTestId('admin-identity-queue')).toBeVisible({ timeout: 15_000 });
		const queue = await page.request.get('/admin/api/trust/verification/queue');
		expect(queue.ok()).toBeTruthy();
		const queueBody = (await queue.json()) as { data: { queue: Array<{ caseId: string }> } };
		expect(queueBody.data.queue.length).toBeGreaterThan(0);

		await page.goto('/admin/login?returnTo=%2Fadmin%2Freports');
		await expect(page).toHaveURL('/admin/reports');
		await page.goto('/admin/login?returnTo=https%3A%2F%2Fexample.invalid');
		await expect(page).toHaveURL('/admin');
	});

	test('a wrong backup code stays on the authenticator step', async ({ page }) => {
		await page.goto('/admin/login');
		await waitForAppReady(page);
		await page.getByLabel('Email').fill(ADMIN_EMAIL);
		await page.getByLabel('Password').fill(ADMIN_PASSWORD);
		await page.getByRole('button', { name: 'Continue' }).click();
		await expect(page.locator('input[name="totpCode"]')).toBeVisible({ timeout: 15_000 });
		await waitForAppReady(page);
		await page.getByRole('button', { name: 'Use a backup code instead' }).click();
		await page.getByLabel('Backup code').fill('not-a-real-code');
		await page.getByRole('button', { name: 'Verify and sign in' }).click();
		await expect(page.getByRole('alert')).toContainText(/invalid authenticator or backup code/i);
		await expect(page.getByLabel('Backup code')).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Admin sign in' })).toBeVisible();
	});

	test('signing out keeps the previous admin page out of Back', async ({ page }) => {
		await signInAdmin(page);
		await page.goto('/admin/accounts');
		await expect(page.getByTestId('admin-account-lookup')).toBeVisible();
		await page.getByRole('button', { name: 'Sign out' }).click();
		await expect(page.getByRole('heading', { name: 'Admin sign in' })).toBeVisible();
		await page.goBack();
		await expect(page.getByRole('heading', { name: 'Admin sign in' })).toBeVisible();
	});

	test('has no critical or serious axe violations on admin login', async ({ page }) => {
		await page.goto('/admin/login');
		await expect(page.getByRole('heading', { name: /admin/i })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
