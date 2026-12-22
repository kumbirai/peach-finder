import { expect, test } from './e2e-fixtures';
import { registerAndVerifySeeker } from './seeker-session';

/** Other specs deep-link to /sign-in; these start where a visitor does — the header link. */
test.describe('Sign in from the homepage header', () => {
	test('header Sign in link opens the form and signs a seeker in', async ({ browser }) => {
		const email = `nav-sign-in-${Date.now()}@example.com`;
		const password = 'password123';

		const setup = await browser.newContext();
		const setupPage = await setup.newPage();
		await registerAndVerifySeeker(setupPage, setupPage.request, email, password, 'Nav Seeker');
		await setup.close();

		const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
		const page = await context.newPage();
		await page.goto('/');
		await page
			.getByRole('navigation', { name: 'Primary' })
			.getByRole('link', { name: 'Sign in', exact: true })
			.click();
		await expect(page).toHaveURL((url) => url.pathname === '/sign-in');

		await page.locator('form[data-form-ready="true"]').waitFor();
		await page.getByLabel('Email').fill(email);
		await page.getByLabel('Password').fill(password);
		await page.getByRole('button', { name: 'Sign in', exact: true }).click();

		await expect(page).not.toHaveURL((url) => url.pathname === '/sign-in');
		await expect(
			page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Account' })
		).toBeVisible();
		await context.close();
	});

	test('wrong password keeps the visitor on the form with an error', async ({ page }) => {
		await page.goto('/sign-in?flow=sign-in');
		await page.locator('form[data-form-ready="true"]').waitFor();
		await page.getByLabel('Email').fill(`nobody-${Date.now()}@example.com`);
		await page.getByLabel('Password').fill('not-the-password');
		await page.getByRole('button', { name: 'Sign in', exact: true }).click();

		await expect(page.getByText('Invalid email or password.')).toBeVisible();
		await expect(page).toHaveURL((url) => url.pathname === '/sign-in');
	});
});
