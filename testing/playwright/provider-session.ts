import { randomBytes } from 'node:crypto';
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import sharp from 'sharp';

export async function selectRegistrationArea(page: Page): Promise<string> {
	const area = page.locator('#areaId[role="combobox"]');
	await expect(area).toBeVisible({ timeout: 15_000 });
	await area.fill('Cape Town');
	const capeTownOption = page
		.locator('#area-options')
		.getByRole('option', { name: 'Cape Town', exact: true });
	await expect(capeTownOption).toBeVisible({ timeout: 10_000 });
	await capeTownOption.click();
	await expect(area).toHaveValue('Cape Town');
	const areaId = await page.locator('input[type="hidden"][name="areaId"]').inputValue();
	expect(areaId, 'registration requires a seeded area').toBeTruthy();
	return areaId;
}

export async function selectOnboardingArea(page: Page, areaId: string): Promise<void> {
	await page.locator('#areaField').selectOption(areaId);
}

async function fillBoundField(page: Page, label: string, value: string): Promise<void> {
	const field = page.getByLabel(label);
	await field.click();
	await field.fill(value);
	await field.dispatchEvent('input');
	await field.dispatchEvent('change');
}

export async function submitProviderRegistrationForm(
	page: Page,
	input: { name: string; email: string; phone: string; password: string }
): Promise<string> {
	await page.goto('/provider/register');
	await page.locator('form[action="?/register"][data-form-ready="true"]').waitFor();
	await fillBoundField(page, 'Your name', input.name);
	await fillBoundField(page, 'Email', input.email);
	await fillBoundField(page, 'Mobile number', input.phone);
	const areaId = await selectRegistrationArea(page);
	await fillBoundField(page, 'Password', input.password);
	await page.locator('input[name="acceptedTerms"]').check();
	await Promise.all([
		page.waitForResponse(
			(res) => res.url().includes('/provider/register') && res.request().method() === 'POST'
		),
		page.getByRole('button', { name: 'Continue' }).click()
	]);
	await expect(page.getByLabel('Verification code')).toBeVisible({ timeout: 20_000 });
	return areaId;
}

export async function registerVerifiedProvider(
	page: Page,
	request: APIRequestContext,
	input: { name: string; email: string; phone: string; password: string }
): Promise<string> {
	const areaId = await submitProviderRegistrationForm(page, input);
	const otpId = await page.locator('input[name="otpId"]').inputValue();
	expect(otpId).toBeTruthy();

	const otpRes = await request.post('/api/dev/otp-code', { data: { otpId } });
	expect(otpRes.ok(), await otpRes.text()).toBeTruthy();
	const { data } = (await otpRes.json()) as { data: { code: string } };

	await page.getByLabel('Verification code').fill(data.code);
	await page.getByRole('button', { name: 'Verify and continue' }).click();
	await expect(page).toHaveURL(/\/provider\/onboarding/, { timeout: 15_000 });
	return areaId;
}

export type PhotoUpload = { name: string; mimeType: string; buffer: Buffer };

async function waitForOnboardingForm(page: Page): Promise<void> {
	await page.locator('main.page[data-form-ready="true"]').waitFor();
}

/** Walks the photos step through `PhotoUploader` (file picker), not direct `/api/media/uploads`. */
export async function uploadProfilePhotosViaUi(
	page: Page,
	photos: readonly PhotoUpload[],
	options: { proveDuplicateOrdinance?: boolean } = {}
): Promise<void> {
	const picker = page.getByLabel('Upload profile photo');
	await expect(picker).toBeVisible({ timeout: 15_000 });
	for (const [index, file] of photos.entries()) {
		await picker.setInputFiles(file);
		await expect(page.getByTestId('gallery-thumb')).toHaveCount(index + 1, { timeout: 20_000 });
		await expect(page.getByText('Photo added to your gallery.')).toBeVisible();
	}
	if (options.proveDuplicateOrdinance && photos.length > 0) {
		await picker.setInputFiles(photos[0]!);
		await expect(page.getByText('This photo is already in your gallery.')).toBeVisible();
		await expect(page.getByTestId('gallery-thumb')).toHaveCount(photos.length);
	}
}

export const SEED_PUBLISH_INTRO = 'Sports recovery specialist walking the reuse path.';

export async function publishOnboardedListingViaUi(
	page: Page,
	areaId: string,
	photos: readonly PhotoUpload[],
	options: { proveDuplicateOrdinance?: boolean } = {}
): Promise<void> {
	await uploadProfilePhotosViaUi(page, photos, options);
	await page.getByRole('link', { name: 'Continue' }).click();
	await expect(page.getByRole('heading', { name: 'Write your introduction' })).toBeVisible({
		timeout: 15_000
	});
	await waitForOnboardingForm(page);
	await page.locator('#introField').fill(SEED_PUBLISH_INTRO);
	await page.getByRole('button', { name: 'Continue' }).click();

	await expect(page.getByRole('heading', { name: 'Add a service' })).toBeVisible({
		timeout: 15_000
	});
	await waitForOnboardingForm(page);
	await page.locator('#serviceName').fill('Deep tissue');
	await page.locator('#durationMinutes').fill('60');
	await page.locator('#priceRands').fill('450');
	await page.getByRole('button', { name: 'Continue' }).click();

	await expect(page.getByRole('heading', { name: 'Languages you speak' })).toBeVisible({
		timeout: 15_000
	});
	await waitForOnboardingForm(page);
	await page.locator('label.chip-selectable', { hasText: 'English' }).click();
	await page.getByRole('button', { name: 'Continue' }).click();

	await expect(page.getByRole('heading', { name: 'Confirm your general area' })).toBeVisible({
		timeout: 15_000
	});
	await waitForOnboardingForm(page);
	await selectOnboardingArea(page, areaId);
	await page.getByRole('button', { name: 'Continue' }).click();

	await expect(page.getByRole('heading', { name: 'Review and publish' })).toBeVisible({
		timeout: 15_000
	});
	await page.locator('form.publish-form button[type="submit"]').click();
	await expect(page).toHaveURL(/\/provider\/dashboard/, { timeout: 15_000 });
}

export async function registerAndPublishProviderViaUi(
	page: Page,
	request: APIRequestContext,
	input: {
		name: string;
		email: string;
		phone: string;
		password: string;
		photos: readonly PhotoUpload[];
		proveDuplicateOrdinance?: boolean;
	}
): Promise<void> {
	const areaId = await registerVerifiedProvider(page, request, input);
	await publishOnboardedListingViaUi(page, areaId, input.photos, {
		proveDuplicateOrdinance: input.proveDuplicateOrdinance
	});
}

export async function createSyntheticProfilePhoto(): Promise<PhotoUpload> {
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
	return { name: 'profile.jpg', mimeType: 'image/jpeg', buffer };
}

/** PNG larger than 512KB so downstream variant generation is exercised. */
export async function createLargeValidProfilePhoto(): Promise<PhotoUpload> {
	const width = 480;
	const height = 480;
	const buffer = await sharp(randomBytes(width * height * 3), {
		raw: { width, height, channels: 3 }
	})
		.png()
		.toBuffer();
	if (buffer.length <= 512 * 1024) {
		throw new Error('large profile photo fixture must exceed 512KB');
	}
	return { name: 'profile.png', mimeType: 'image/png', buffer };
}

export async function uploadSingleSyntheticPhotoViaUi(
	page: Page,
	options: { proveDuplicateOrdinance?: boolean } = {}
): Promise<void> {
	await uploadProfilePhotosViaUi(page, [await createSyntheticProfilePhoto()], options);
}

export async function rejectOversizeProfilePhotoViaUi(page: Page): Promise<void> {
	const picker = page.getByLabel('Upload profile photo');
	await picker.setInputFiles({
		name: 'big.jpg',
		mimeType: 'image/jpeg',
		buffer: Buffer.alloc(10 * 1024 * 1024 + 1, 1)
	});
	await expect(
		page.getByText('This image is too large. Photos must be 10 MB or smaller.')
	).toBeVisible();
}

export async function registerAndPublishProvider(
	page: Page,
	request: APIRequestContext,
	input: {
		name: string;
		email: string;
		phone: string;
		password: string;
		photos?: readonly PhotoUpload[];
		proveDuplicateOrdinance?: boolean;
	}
): Promise<void> {
	const photos = input.photos ?? [await createSyntheticProfilePhoto()];
	await registerAndPublishProviderViaUi(page, request, {
		...input,
		photos,
		proveDuplicateOrdinance: input.proveDuplicateOrdinance
	});
}
