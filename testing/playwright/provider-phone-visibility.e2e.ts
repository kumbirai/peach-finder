import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { assertPrimaryListingLive } from './live-backend-assert';
import { registerAndPublishProvider as publishFreshProvider } from './provider-session';

async function registerSeeker(
	page: import('@playwright/test').Page,
	email: string,
	password: string
) {
	await page.goto('/sign-in?flow=sign-up&returnTo=/profile');
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Your name').fill('Phone Vis Seeker');
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.locator('input[name="acceptedTerms"]').check();
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page).toHaveURL((url) => url.pathname === '/profile');
}

async function clickPhoneVisibilityToggle(
	page: import('@playwright/test').Page,
	toggle: import('@playwright/test').Locator
) {
	await toggle.scrollIntoViewIfNeeded();
	const [response] = await Promise.all([
		page.waitForResponse(
			(res) =>
				res.url().includes('/api/provider/profile/phone-visibility') &&
				res.request().method() === 'PUT',
			{ timeout: 60_000 }
		),
		toggle.click()
	]);
	expect(response.ok(), await response.text()).toBeTruthy();
}

test.describe('US-PONB-07 control phone number exposure', () => {
	test('TC-PONB-07a/b/c: default OFF, toggle ON, signed-in always sees phone', async ({
		page,
		request,
		browser
	}) => {
		const stamp = Date.now();
		await publishFreshProvider(page, request, {
			name: 'Phone Vis E2E',
			email: `e2e-phone-vis-${stamp}@example.com`,
			phone: `082${String(stamp).slice(-7)}`,
			password: 'password123'
		});
		const meRes = await page.request.get('/api/provider/me/profile');
		const meBody = (await meRes.json()) as {
			data: { profileId: string; phoneVisible: boolean };
		};
		const { profileId } = meBody.data;
		expect(meBody.data.phoneVisible).toBe(false);

		const anonContext = await browser.newContext();
		const anonPage = await anonContext.newPage();

		const apiOff = await anonPage.request.get(`/api/provider/profile/${profileId}`);
		expect(apiOff.ok()).toBeTruthy();
		const apiOffBody = (await apiOff.json()) as { data: Record<string, unknown> };
		expect(apiOffBody.data.phone).toBeUndefined();
		expect('phone' in apiOffBody.data).toBe(false);

		const htmlOff = await anonPage.goto(`/provider/${profileId}`);
		expect(htmlOff?.ok()).toBeTruthy();
		expect(await htmlOff!.text()).not.toMatch(/tel:\+27/);
		await expect(anonPage.getByRole('link', { name: 'Call' })).toHaveCount(0);

		await page.goto('/provider/profile/edit');
		await page.locator('main.page[data-form-ready="true"]').waitFor();
		await expect(
			page.getByText('Show my phone number to visitors without an account')
		).toBeVisible();
		const toggle = page.getByRole('switch', {
			name: 'Show my phone number to visitors without an account'
		});
		await expect(toggle).toHaveAttribute('aria-checked', 'false');

		await clickPhoneVisibilityToggle(page, toggle);
		await expect(toggle).toHaveAttribute('aria-checked', 'true', { timeout: 30_000 });
		await expect
			.poll(async () => {
				const me = await page.request.get('/api/provider/me/profile');
				if (!me.ok()) return false;
				const body = (await me.json()) as { data: { phoneVisible: boolean } };
				return body.data.phoneVisible;
			})
			.toBe(true);

		await expect
			.poll(async () => {
				const apiOn = await anonPage.request.get(`/api/provider/profile/${profileId}`);
				if (!apiOn.ok()) return null;
				const body = (await apiOn.json()) as { data: { phone?: string } };
				return body.data.phone ?? null;
			})
			.toMatch(/^\+27/);

		await anonPage.goto(`/provider/${profileId}`);
		await expect(anonPage.getByRole('link', { name: 'Call' })).toBeVisible();
		await expect(anonPage.getByRole('link', { name: 'Call' })).toHaveAttribute('href', /^tel:\+27/);
		await expect(anonPage.getByTestId('profile-phone')).toContainText('+27');

		await clickPhoneVisibilityToggle(page, toggle);
		await expect(toggle).toHaveAttribute('aria-checked', 'false', { timeout: 30_000 });
		await expect
			.poll(async () => {
				const me = await page.request.get('/api/provider/me/profile');
				if (!me.ok()) return 'pending';
				const body = (await me.json()) as { data: { phoneVisible: boolean } };
				return body.data.phoneVisible;
			})
			.toBe(false);

		await expect
			.poll(async () => {
				const apiOffAgain = await anonPage.request.get(`/api/provider/profile/${profileId}`);
				if (!apiOffAgain.ok()) return 'pending';
				const apiOffAgainBody = (await apiOffAgain.json()) as {
					data: Record<string, unknown>;
				};
				return apiOffAgainBody.data.phone ?? null;
			})
			.toBeNull();

		await page.reload();
		await expect(toggle).toHaveAttribute('aria-checked', 'false');

		await clickPhoneVisibilityToggle(page, toggle);
		await expect(toggle).toHaveAttribute('aria-checked', 'true', { timeout: 30_000 });
		await expect
			.poll(async () => {
				const me = await page.request.get('/api/provider/me/profile');
				if (!me.ok()) return 'pending';
				const body = (await me.json()) as { data: { phoneVisible: boolean } };
				return body.data.phoneVisible;
			})
			.toBe(true);
		await page.reload();
		await expect(toggle).toHaveAttribute('aria-checked', 'true', { timeout: 30_000 });

		const seekerContext = await browser.newContext();
		const seekerPage = await seekerContext.newPage();
		const seekerEmail = `seeker-phone-vis-${Date.now()}@example.com`;
		await registerSeeker(seekerPage, seekerEmail, 'password123');

		const signedInApi = await seekerPage.request.get(`/api/provider/profile/${profileId}`);
		const signedInBody = (await signedInApi.json()) as { data: { phone?: string } };
		expect(signedInBody.data.phone).toMatch(/^\+27/);

		await seekerPage.goto(`/provider/${profileId}`);
		await expect(seekerPage.getByRole('link', { name: 'Call' })).toBeVisible();
		await expect(seekerPage.getByRole('link', { name: 'Call' })).toHaveAttribute(
			'href',
			/^tel:\+27/
		);
		await expect(seekerPage.getByTestId('profile-phone')).toContainText('+27');

		await anonContext.close();
		await seekerContext.close();
	});

	test('phone visibility setting has no critical or serious axe violations', async ({
		page,
		request
	}) => {
		const stamp = Date.now();
		await publishFreshProvider(page, request, {
			name: 'Phone Axe E2E',
			email: `e2e-phone-axe-${stamp}@example.com`,
			phone: `082${String(stamp).slice(-7)}`,
			password: 'password123'
		});
		await page.goto('/provider/profile/edit');
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});

	test('intro save does not show phone visibility saved message', async ({ page, request }) => {
		const stamp = Date.now();
		await publishFreshProvider(page, request, {
			name: 'Phone Intro E2E',
			email: `e2e-phone-intro-${stamp}@example.com`,
			phone: `082${String(stamp).slice(-7)}`,
			password: 'password123'
		});
		await page.goto('/provider/profile/edit');
		await page.locator('main.page[data-form-ready="true"]').waitFor();

		const introField = page.locator('#introField');
		await introField.fill('Updated intro for phone visibility isolation check.');
		await page.getByRole('button', { name: 'Save introduction' }).click();

		await expect(page.getByText('Introduction saved to your live listing.')).toBeVisible();
		await expect(
			page.getByText('Saved — your number is hidden from visitors without an account')
		).toHaveCount(0);
		await expect(
			page.getByText('Saved — visitors without an account can now call you from your profile')
		).toHaveCount(0);
	});
});
