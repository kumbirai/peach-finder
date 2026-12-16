import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import sharp from 'sharp';
import { assertPrimaryListingLive } from './live-backend-assert';
import { registerVerifiedProvider } from './provider-session';

async function uploadTestPhoto(page: import('@playwright/test').Page) {
	const stamp = Date.now();
	const buffer = await sharp({
		create: {
			width: 64 + (stamp % 20),
			height: 64 + (stamp % 17),
			channels: 3,
			background: { r: stamp % 200, g: (stamp >> 3) % 200, b: (stamp >> 5) % 200 }
		}
	})
		.jpeg()
		.toBuffer();

	const file = { name: 'profile.jpg', mimeType: 'image/jpeg', buffer };
	const picker = page.getByLabel('Upload profile photo');
	await picker.setInputFiles(file);
	await expect(page.getByTestId('gallery-thumb')).toHaveCount(1, { timeout: 20_000 });
	await expect(page.getByText('Photo added to your gallery.')).toBeVisible();
	await expect(page).toHaveURL(/step=photos/);
	await picker.setInputFiles(file);
	await expect(page.getByText('This photo is already in your gallery.')).toBeVisible();
	await expect(page.getByTestId('gallery-thumb')).toHaveCount(1);
	await expect(page.getByRole('link', { name: 'Continue' })).toBeVisible({ timeout: 10_000 });
}

async function registerFreshProvider(
	page: import('@playwright/test').Page,
	request: import('@playwright/test').APIRequestContext
): Promise<{ email: string; password: string }> {
	const stamp = Date.now();
	const email = `e2e-onboarding-${stamp}@example.com`;
	const password = 'password123';
	const phone = `084${String(stamp).slice(-7)}`;

	await registerVerifiedProvider(page, request, {
		name: 'Onboarding E2E',
		email,
		phone,
		password
	});

	return { email, password };
}

test.describe('US-PONB-02 guided onboarding', () => {
	test('all six steps and the empty dashboard fit at phone widths', async ({ page, request }) => {
		await registerFreshProvider(page, request);
		for (const width of [320, 390]) {
			await page.setViewportSize({ width, height: 844 });
			for (const step of ['photos', 'intro', 'services', 'languages', 'area', 'publish']) {
				await page.goto(`/provider/onboarding?step=${step}`);
				await expect(page.getByRole('heading', { name: 'Set up your profile' })).toBeVisible();
				const documentWidth = await page.evaluate(async () => {
					await document.fonts.ready;
					return document.documentElement.scrollWidth;
				});
				expect(documentWidth, `${step} at ${width}px`).toBeLessThanOrEqual(width);
			}
			await page.goto('/provider/dashboard');
			await expect(page.getByRole('heading', { name: 'Your dashboard' })).toBeVisible();
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
				width
			);
		}
	});

	test('TC-PONB-02a: checklist resumes at services after photos and intro', async ({
		page,
		request,
		browser
	}) => {
		const credentials = await registerFreshProvider(page, request);

		await expect(page.getByRole('heading', { name: 'Add your photos' })).toBeVisible();
		await uploadTestPhoto(page);
		await page.getByRole('link', { name: 'Continue' }).click();

		await expect(page.getByRole('heading', { name: 'Write your introduction' })).toBeVisible();
		await page.locator('main.page[data-form-ready="true"]').waitFor();
		await page
			.locator('#introField')
			.fill('Deep tissue specialist with a calm, focused approach to sports recovery.');
		await page.getByRole('button', { name: 'Continue' }).click();
		await expect(page.getByRole('heading', { name: 'Add a service' })).toBeVisible({
			timeout: 15_000
		});

		await page.context().close();

		const freshContext = await browser.newContext();
		const freshPage = await freshContext.newPage();
		await freshPage.goto('/sign-in?flow=sign-in&returnTo=/provider/onboarding');
		await freshPage.locator('form[data-form-ready="true"]').waitFor();
		await freshPage.getByLabel('Email').fill(credentials.email);
		await freshPage.getByLabel('Password').fill(credentials.password);
		await freshPage.getByRole('button', { name: 'Sign in' }).click();
		await expect(freshPage).toHaveURL('/provider/onboarding');

		await expect(freshPage.getByRole('heading', { name: 'Add a service' })).toBeVisible({
			timeout: 20_000
		});
		await freshContext.close();
	});

	test('TC-PONB-02b: publish readiness names missing fields after partial completion', async ({
		page,
		request
	}) => {
		await registerFreshProvider(page, request);

		await uploadTestPhoto(page);
		await page.getByRole('link', { name: 'Continue' }).click();
		await page.locator('main.page[data-form-ready="true"]').waitFor();
		await page.locator('#introField').fill('Intro for readiness test.');
		await page.getByRole('button', { name: 'Continue' }).click();
		await expect(page.getByRole('heading', { name: 'Add a service' })).toBeVisible();

		await page.goto('/provider/onboarding?step=publish');

		await expect(page.getByRole('heading', { name: 'Review and publish' })).toBeVisible();
		await expect(page.getByRole('status')).toContainText('at least one priced service');
		await expect(page.getByRole('status')).toContainText('at least one language');
	});

	test('onboarding wizard has no critical or serious axe violations', async ({ page, request }) => {
		await registerFreshProvider(page, request);
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
