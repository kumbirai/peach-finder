import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { assertPrimaryListingLive } from './live-backend-assert';
import {
	createLargeValidProfilePhoto,
	registerVerifiedProvider,
	rejectOversizeProfilePhotoViaUi,
	uploadProfilePhotosViaUi,
	uploadSingleSyntheticPhotoViaUi
} from './provider-session';

async function registerFreshProvider(
	page: import('@playwright/test').Page,
	request: import('@playwright/test').APIRequestContext
): Promise<{ email: string; password: string }> {
	const stamp = Date.now();
	const email = `e2e-profile-build-${stamp}@example.com`;
	const password = 'password123';
	const phone = `083${String(stamp).slice(-7)}`;

	await registerVerifiedProvider(page, request, {
		name: 'Profile Build E2E',
		email,
		phone,
		password
	});

	return { email, password };
}

test.describe('US-PONB-03 build the profile itself', () => {
	test('TC-PONB-03a/b: uploads a real photo and rejects oversize file', async ({
		page,
		request
	}) => {
		await registerFreshProvider(page, request);
		await uploadProfilePhotosViaUi(page, [await createLargeValidProfilePhoto()]);
		await rejectOversizeProfilePhotoViaUi(page);
	});

	test('TC-PONB-03d: intro live counter respects 600 char cap', async ({ page, request }) => {
		await registerFreshProvider(page, request);
		await uploadSingleSyntheticPhotoViaUi(page);
		await page.getByRole('link', { name: 'Continue' }).click();
		await expect(page.getByRole('heading', { name: 'Write your introduction' })).toBeVisible({
			timeout: 15_000
		});

		const intro = 'x'.repeat(650);
		await page.locator('main.page[data-form-ready="true"]').waitFor();
		await page.locator('#introField').fill(intro);
		const value = await page.locator('#introField').inputValue();
		expect(value.length).toBeLessThanOrEqual(600);
		await expect(page.getByText(/\/ 600/)).toBeVisible();
	});

	test('TC-PONB-03e/f: tag proposal and area-only location', async ({ page, request }) => {
		await registerFreshProvider(page, request);

		await uploadSingleSyntheticPhotoViaUi(page);
		await page.getByRole('link', { name: 'Continue' }).click();
		await expect(page.getByRole('heading', { name: 'Write your introduction' })).toBeVisible({
			timeout: 15_000
		});
		const introText = 'Warm, focused deep tissue sessions.';
		await page.locator('main.page[data-form-ready="true"]').waitFor();
		await page.locator('#introField').fill(introText);
		await page.getByRole('button', { name: 'Continue' }).click();

		await page.locator('main.page[data-form-ready="true"]').waitFor();
		await page.locator('#serviceName').fill('Deep tissue');
		await page.locator('main.page[data-form-ready="true"]').waitFor();
		await page.locator('#durationMinutes').fill('60');
		await page.locator('main.page[data-form-ready="true"]').waitFor();
		await page.locator('#priceRands').fill('450');
		await page.getByPlaceholder('Propose a new tag').fill('Hot stone');
		await page.getByRole('button', { name: 'Propose' }).click();
		await expect(page.getByRole('status')).toContainText('submitted for review', {
			timeout: 15_000
		});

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
		await page.locator('main.page[data-form-ready="true"]').waitFor();
		await page.locator('label.chip-selectable', { hasText: 'English' }).click();
		await page.getByRole('button', { name: 'Continue' }).click();
		await expect(page.getByRole('heading', { name: 'Confirm your general area' })).toBeVisible({
			timeout: 15_000
		});

		await expect(page.locator('#areaField')).toBeVisible();
		await expect(page.getByLabel('Street address')).toHaveCount(0);

		await page.locator('main.page[data-form-ready="true"]').waitFor();
		await page.locator('#areaField').selectOption({ index: 1 });
		await page.getByRole('button', { name: 'Continue' }).click();
		await expect(page.getByRole('heading', { name: 'Review and publish' })).toBeVisible({
			timeout: 15_000
		});
		await expect(page.getByText(`${introText.length} / 600 characters`)).toBeVisible();
	});

	test('photos step has no critical or serious axe violations', async ({ page, request }) => {
		await registerFreshProvider(page, request);
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
