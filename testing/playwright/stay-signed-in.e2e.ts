import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { assertPrimaryListingLive } from './live-backend-assert';
import { registerAndVerifySeeker } from './seeker-session';

async function signInSeeker(
	page: import('@playwright/test').Page,
	email: string,
	password: string
) {
	await page.goto('/sign-in?returnTo=/profile&flow=sign-in');
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.locator('form button[type="submit"]').click();
	await expect(page).toHaveURL((url) => url.pathname === '/profile');
}

test.describe('US-ACC-03 stay signed in, sign out anywhere', () => {
	test('TC-ACC-03a: session persists across browser restarts', async ({ browser }) => {
		const email = `persist-${Date.now()}@example.com`;
		const password = 'password123';
		const context = await browser.newContext();
		const page = await context.newPage();

		await registerAndVerifySeeker(page, page.request, email, password, 'E2E Seeker');
		await expect(page.getByLabel('Display name')).toHaveValue('E2E Seeker');

		const storage = await context.storageState();
		await context.close();

		const restored = await browser.newContext({ storageState: storage });
		const again = await restored.newPage();
		await again.goto('/profile');
		await expect(again.getByLabel('Display name')).toHaveValue('E2E Seeker');
		await restored.close();
	});

	test('TC-ACC-03b: sign out revokes only the current device session', async ({ browser }) => {
		const email = `signout-${Date.now()}@example.com`;
		const password = 'password123';

		const contextA = await browser.newContext();
		const pageA = await contextA.newPage();
		await registerAndVerifySeeker(pageA, pageA.request, email, password, 'E2E Seeker');

		const contextB = await browser.newContext();
		const pageB = await contextB.newPage();
		await signInSeeker(pageB, email, password);

		await pageA.goto('/profile');
		await pageA
			.getByRole('region', { name: 'Sign out' })
			.getByRole('button', { name: 'Sign out' })
			.click();
		await expect(pageA).toHaveURL('/');

		await pageA.goto('/profile');
		await expect(
			pageA.getByRole('main').getByRole('link', { name: 'Sign in', exact: true })
		).toBeVisible();

		await pageB.goto('/profile');
		await expect(pageB.getByLabel('Display name')).toHaveValue('E2E Seeker');

		await contextA.close();
		await contextB.close();
	});

	test('TC-ACC-03c: password reset link works once within one hour', async ({ page, request }) => {
		const email = `reset-e2e-${Date.now()}@example.com`;
		const password = 'password123';

		await registerAndVerifySeeker(page, page.request, email, password, 'E2E Seeker');

		await page.goto('/forgot-password');
		await page.getByLabel('Email').fill(email);
		await page.getByRole('button', { name: 'Send reset link' }).click();
		await expect(page.getByRole('status')).toContainText(/sent/i, { timeout: 15_000 });

		let resetToken = '';
		await expect
			.poll(async () => {
				const tokenRes = await request.post('/api/dev/password-reset-token', { data: { email } });
				if (!tokenRes.ok()) return null;
				const body = (await tokenRes.json()) as { data: { token: string } };
				resetToken = body.data.token;
				return resetToken;
			})
			.toBeTruthy();
		const data = { token: resetToken };

		await page.goto(`/reset-password?token=${data.token}`);
		await page.getByLabel('New password').fill('newpassword123');
		await page.getByLabel('Confirm password').fill('newpassword123');
		await page.getByRole('button', { name: 'Update password' }).click();
		await expect(page).toHaveURL(/\/sign-in\?reset=1/);

		await signInSeeker(page, email, 'newpassword123');

		await page.goto(`/reset-password?token=${data.token}`);
		await expect(page.getByText(/invalid or has expired/i)).toBeVisible();
		await expect(page.getByLabel('New password')).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Request a new link' })).toBeVisible();
	});

	test('TC-ACC-03d: password change revokes other sessions', async ({ browser, request }) => {
		const email = `pwchange-${Date.now()}@example.com`;
		const password = 'password123';

		const contextA = await browser.newContext();
		const pageA = await contextA.newPage();
		await registerAndVerifySeeker(pageA, pageA.request, email, password, 'E2E Seeker');

		const contextB = await browser.newContext();
		const pageB = await contextB.newPage();
		await signInSeeker(pageB, email, password);

		await pageA.goto('/profile');
		await pageA.getByLabel('Current password').fill(password);
		await pageA.getByLabel('New password', { exact: true }).fill('updatedpass123');
		await pageA.getByLabel('Confirm new password').fill('updatedpass123');
		await pageA.getByRole('button', { name: 'Update password' }).click();
		await expect(pageA.getByText('Password updated.')).toBeVisible();

		const cookiesB = await contextB.cookies();
		const sessionCookie = cookiesB.find((c) => c.name === 'pf_session');
		expect(sessionCookie).toBeTruthy();
		const pingB = await request.get('/api/session/ping', {
			headers: { cookie: `pf_session=${sessionCookie!.value}` }
		});
		expect(pingB.status()).toBe(401);

		await pageA.reload();
		await expect(pageA.getByLabel('Display name')).toHaveValue('E2E Seeker');

		await contextA.close();
		await contextB.close();
	});

	test('profile and reset screens have no critical or serious axe violations', async ({ page }) => {
		await page.goto('/profile');
		await assertPrimaryListingLive(page.request);
		let results = await new AxeBuilder({ page }).analyze();
		let serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);

		await page.goto('/forgot-password');
		results = await new AxeBuilder({ page }).analyze();
		serious = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
		expect(serious).toEqual([]);
	});
});
