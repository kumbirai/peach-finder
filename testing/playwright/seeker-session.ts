import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { completeSignInIfNeeded } from './sign-in-flow';

export async function fetchDevVerificationToken(
	request: APIRequestContext,
	email: string
): Promise<string> {
	const normalizedEmail = email.trim().toLowerCase();
	for (let attempt = 0; attempt < 20; attempt++) {
		const tokenRes = await request.post('/api/dev/verification-token', {
			data: { email: normalizedEmail }
		});
		if (tokenRes.ok()) {
			const { data } = (await tokenRes.json()) as { data: { token: string } };
			return data.token;
		}
		await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
	}
	throw new Error(`Dev verification token unavailable for ${normalizedEmail}`);
}

export async function registerAndVerifySeeker(
	page: Page,
	request: APIRequestContext,
	email: string,
	password: string,
	name: string
): Promise<void> {
	const normalizedEmail = email.trim().toLowerCase();
	await page.goto('/sign-in?flow=sign-up&returnTo=/profile');
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Your name').fill(name);
	await page.getByLabel('Email').fill(normalizedEmail);
	await page.getByLabel('Password').fill(password);
	await page.locator('input[name="acceptedTerms"]').check();
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.locator('#account-heading')).toBeVisible({ timeout: 15_000 });

	const tokenData = { token: await fetchDevVerificationToken(request, normalizedEmail) };
	await page.goto(`/verify-email?token=${tokenData.token}&returnTo=/profile`, {
		waitUntil: 'domcontentloaded'
	});
	await page.getByRole('button', { name: 'Verify email' }).click();
	await expect(page).toHaveURL((url) => url.pathname === '/profile', { timeout: 15_000 });
}

export async function signInSeeker(
	page: Page,
	email: string,
	password: string,
	returnTo = '/profile'
): Promise<void> {
	await completeSignInIfNeeded(page, email, password, returnTo);
}

export async function signOutIfNeeded(page: Page): Promise<void> {
	// Sign out lives on the account page; anonymous visitors are redirected to sign-in instead.
	await page.goto('/profile');
	const signOut = page.getByRole('button', { name: 'Sign out' });
	if (await signOut.isVisible().catch(() => false)) {
		await signOut.click();
		await expect(signOut).toHaveCount(0, { timeout: 15_000 });
	}
}
