import { expect, type APIRequestContext, type Page } from '@playwright/test';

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
	const origin = new URL(page.url()).origin;

	const registerRes = await page.request.post('/sign-in?/register', {
		headers: { Origin: origin },
		form: {
			displayName: name,
			email: normalizedEmail,
			password,
			acceptedTerms: 'on',
			returnTo: '/profile',
			messageDraft: ''
		}
	});
	expect(
		registerRes.ok() || (registerRes.status() >= 300 && registerRes.status() < 400),
		await registerRes.text()
	).toBeTruthy();

	await page.goto('/profile', { waitUntil: 'domcontentloaded' });
	await expect(page.locator('#account-heading')).toBeVisible({ timeout: 15_000 });

	let tokenRes = await page.request.post('/api/dev/verification-token', {
		data: { email: normalizedEmail }
	});
	for (let attempt = 0; !tokenRes.ok() && attempt < 20; attempt++) {
		await page.waitForTimeout(250 * (attempt + 1));
		tokenRes = await page.request.post('/api/dev/verification-token', {
			data: { email: normalizedEmail }
		});
	}
	expect(tokenRes.ok(), await tokenRes.text()).toBeTruthy();
	const { data: tokenData } = (await tokenRes.json()) as { data: { token: string } };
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
	await page.goto(`/sign-in?flow=sign-in&returnTo=${encodeURIComponent(returnTo)}`);
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page).toHaveURL(new RegExp(returnTo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), {
		timeout: 15_000
	});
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
