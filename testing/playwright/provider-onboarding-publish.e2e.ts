import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { assertPrimaryListingLive, assertSearchContainsProfile } from './live-backend-assert';
import { registerVerifiedProvider, uploadSingleSyntheticPhotoViaUi } from './provider-session';

async function registerFreshProvider(
	page: import('@playwright/test').Page,
	request: import('@playwright/test').APIRequestContext
): Promise<{ email: string; password: string; registeredAt: number }> {
	const registeredAt = Date.now();
	const stamp = registeredAt;
	const email = `e2e-publish-${stamp}@example.com`;
	const password = 'password123';
	const phone = `082${String(stamp).slice(-7)}`;

	await registerVerifiedProvider(page, request, {
		name: 'Publish E2E',
		email,
		phone,
		password
	});

	return { email, password, registeredAt };
}

async function waitForOnboardingForm(page: import('@playwright/test').Page) {
	await page.locator('main.page[data-form-ready="true"]').waitFor();
}

async function completeOnboardingEssentials(page: import('@playwright/test').Page) {
	await waitForOnboardingForm(page);
	await uploadSingleSyntheticPhotoViaUi(page);
	await page.getByRole('link', { name: 'Continue' }).click();
	await expect(page.getByRole('heading', { name: 'Write your introduction' })).toBeVisible({
		timeout: 15_000
	});
	await waitForOnboardingForm(page);
	const intro = 'Sports recovery specialist with a calm, focused approach.';
	await page.locator('main.page[data-form-ready="true"]').waitFor();
	await page.locator('#introField').fill(intro);
	await page.getByRole('button', { name: 'Continue' }).click();

	await expect(page.getByRole('heading', { name: 'Add a service' })).toBeVisible({
		timeout: 15_000
	});
	await waitForOnboardingForm(page);
	await page.locator('main.page[data-form-ready="true"]').waitFor();
	await page.locator('#serviceName').fill('Deep tissue');
	await page.locator('main.page[data-form-ready="true"]').waitFor();
	await page.locator('#durationMinutes').fill('60');
	await page.locator('main.page[data-form-ready="true"]').waitFor();
	await page.locator('#priceRands').fill('450');
	await page.getByRole('button', { name: 'Continue' }).click();

	await expect(page.getByRole('heading', { name: 'Languages you speak' })).toBeVisible({
		timeout: 15_000
	});
	await waitForOnboardingForm(page);
	await page.locator('main.page[data-form-ready="true"]').waitFor();
	await page.locator('label.chip-selectable', { hasText: 'English' }).click();
	await page.getByRole('button', { name: 'Continue' }).click();

	await expect(page.getByRole('heading', { name: 'Confirm your general area' })).toBeVisible({
		timeout: 15_000
	});
	await waitForOnboardingForm(page);
	await page.locator('main.page[data-form-ready="true"]').waitFor();
	await page.locator('#areaField').selectOption({ index: 1 });
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page.getByRole('heading', { name: 'Review and publish' })).toBeVisible({
		timeout: 15_000
	});
	return intro;
}

test.describe('US-PONB-04 provider onboarding publish', () => {
	test('TC-PONB-04a/b/c: publish is instant, trial starts at publish, search within 30s', async ({
		page,
		request,
		browser
	}) => {
		const { registeredAt } = await registerFreshProvider(page, request);
		const intro = await completeOnboardingEssentials(page);

		await expect(page.getByText(/pending review|approval queue|under review/i)).toHaveCount(0);

		const publishStarted = Date.now();
		await page.locator('form.publish-form button[type="submit"]').click();
		await expect(page).toHaveURL((url) => url.pathname === '/provider/dashboard', {
			timeout: 15_000
		});
		await expect(page.getByText(/pending review|approval queue|under review/i)).toHaveCount(0);

		const meRes = await page.request.get('/api/provider/me/profile');
		expect(meRes.ok()).toBeTruthy();
		const meBody = (await meRes.json()) as {
			data: {
				profileId: string;
				publishState: string;
				listing: { trialStartedAt: string | null; trialEndsAt: string | null };
			};
		};
		expect(meBody.data.publishState).toBe('published');
		expect(meBody.data.listing?.trialStartedAt).toBeTruthy();
		const trialStarted = Date.parse(meBody.data.listing!.trialStartedAt!);
		expect(trialStarted).toBeGreaterThanOrEqual(publishStarted - 5_000);
		expect(trialStarted).toBeGreaterThan(registeredAt + 1_000);

		const anonContext = await browser.newContext();
		const anonPage = await anonContext.newPage();
		const publicRes = await anonPage.request.get(`/provider/${meBody.data.profileId}`);
		expect(publicRes.ok()).toBeTruthy();
		const publicHtml = await publicRes.text();
		expect(publicHtml).toContain(intro.slice(0, 40));
		await anonContext.close();

		await assertSearchContainsProfile(
			page.request,
			meBody.data.profileId,
			`?q=${encodeURIComponent('Publish E2E')}`
		);

		await page.goto('/provider/onboarding');
		await expect(page.getByRole('heading', { name: 'Your dashboard' })).toBeVisible({
			timeout: 20_000
		});
		await expect(page.getByRole('region', { name: 'Free listing period' })).toContainText(
			'Active listing'
		);
	});

	test('saving a service with a tag that no longer exists reports not found', async ({
		page,
		request,
		baseURL
	}) => {
		await registerFreshProvider(page, request);
		const response = await page.request.post('/provider/onboarding?/saveService', {
			headers: { Accept: 'text/html', Origin: new URL(baseURL!).origin },
			form: {
				name: 'Deep tissue',
				durationMinutes: '60',
				priceRands: '450',
				tagIds: '01890000-0000-7000-8000-000000000000'
			},
			maxRedirects: 0
		});
		expect(response.status()).toBe(404);
		expect(await response.text()).toContain(
			'One of those search tags is no longer offered. Choose again.'
		);
	});

	test('publish step has no critical or serious axe violations', async ({ page, request }) => {
		await registerFreshProvider(page, request);
		await completeOnboardingEssentials(page);
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
