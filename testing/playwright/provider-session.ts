import { expect, type APIRequestContext, type Page } from '@playwright/test';
import sharp from 'sharp';

export async function selectRegistrationArea(page: Page): Promise<string> {
	const areaId = await page.locator('#areaId option').nth(1).getAttribute('value');
	expect(areaId, 'registration requires a seeded area').toBeTruthy();
	await page.locator('#areaId').selectOption(areaId!);
	await expect(page.locator('#areaId')).toHaveValue(areaId!);
	return areaId!;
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

type PhotoUpload = { name: string; mimeType: string; buffer: Buffer };

async function placeholderProfilePhoto(): Promise<PhotoUpload> {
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

export async function publishOnboardedListing(
	page: Page,
	areaId: string,
	photos?: readonly PhotoUpload[]
): Promise<void> {
	const origin = new URL(page.url()).origin;
	for (const file of photos ?? [await placeholderProfilePhoto()]) {
		const uploadRes = await page.request.post('/api/media/uploads', {
			headers: { Origin: origin },
			multipart: { file, scope: 'profile_photo' }
		});
		expect(uploadRes.ok(), `${file.name}: ${await uploadRes.text()}`).toBeTruthy();
		const uploadBody = (await uploadRes.json()) as { data: { photoId: string } };
		const attachRes = await page.request.post('/api/provider/profile/photos', {
			data: { photoId: uploadBody.data.photoId }
		});
		expect(attachRes.ok(), `${file.name}: ${await attachRes.text()}`).toBeTruthy();
	}

	for (const [action, form] of [
		['saveIntro', { intro: 'Sports recovery specialist walking the reuse path.' }],
		['saveService', { name: 'Deep tissue', durationMinutes: '60', priceRands: '450' }],
		['saveLanguages', { codes: 'en' }],
		['saveArea', { areaId }],
		['publish', {}]
	] as const) {
		const response = await page.request.post(`/provider/onboarding?/${action}`, {
			headers: { Accept: 'text/html', Origin: origin },
			form,
			maxRedirects: 0
		});
		expect(response.status(), `${action} ${response.status()}`).toBe(303);
	}

	await page.goto('/provider/dashboard');
	await expect(page).toHaveURL(/\/provider\/dashboard/, { timeout: 15_000 });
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
	}
): Promise<void> {
	const areaId = await registerVerifiedProvider(page, request, input);
	await publishOnboardedListing(page, areaId, input.photos);
}
