import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import sharp from 'sharp';
import { assertPrimaryListingLive } from './live-backend-assert';
import {
	SEED_CORE_PRIMARY_PROFILE_ID,
	SEED_DUAL_ROLE_EMAIL,
	SEED_DUAL_ROLE_PASSWORD
} from '../../scripts/seed-core';

const STREET_ADDRESS_LABELS = [
	'Street address',
	'Street',
	'Physical address',
	'Exact address',
	'Address line'
];

async function createGeotaggedJpeg(): Promise<Buffer> {
	const stamp = Date.now();
	return sharp({
		create: {
			width: 96 + (stamp % 17),
			height: 96 + (stamp % 13),
			channels: 3,
			background: { r: 180 + (stamp % 40), g: 140, b: 100 }
		}
	})
		.jpeg()
		.withMetadata({
			exif: {
				IFD0: { Make: 'E2EFixtureCam' },
				IFD3: {
					GPSLatitude: '26/1',
					GPSLatitudeRef: 'S',
					GPSLongitude: '28/1',
					GPSLongitudeRef: 'E'
				}
			}
		})
		.toBuffer();
}

async function signInAsSeedProvider(page: import('@playwright/test').Page): Promise<void> {
	await page.goto('/sign-in?flow=sign-in&returnTo=%2Fmessages');
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Email').fill(SEED_DUAL_ROLE_EMAIL);
	await page.getByLabel('Password').fill(SEED_DUAL_ROLE_PASSWORD);
	await page.locator('form button[type="submit"]').click();
	await expect(page).toHaveURL(/\/messages/, { timeout: 15_000 });
	await page.getByRole('link', { name: 'Account', exact: true }).click();
	await expect(page).toHaveURL(/\/profile/);
	await page.getByRole('link', { name: 'Provider', exact: true }).click();
	await expect(page).toHaveURL((url) => url.pathname === '/provider/dashboard', {
		timeout: 15_000
	});
}

test.describe('US-PRIV-02 my address is not in the system', () => {
	test('TC-PRIV-02a: provider forms expose area only, never a street-address field', async ({
		page
	}) => {
		await page.goto('/provider/register');
		await expect(page.getByLabel('General service area')).toBeVisible();
		for (const label of STREET_ADDRESS_LABELS) {
			await expect(page.getByLabel(label)).toHaveCount(0);
		}
		await expect(page.locator('input[name="street"]')).toHaveCount(0);
		await expect(page.locator('input[name="address"]')).toHaveCount(0);
		await expect(
			page.getByText('Only your general suburb or area is ever shown publicly')
		).toBeVisible();

		await signInAsSeedProvider(page);
		await page.goto('/provider/onboarding?step=area&edit=1');
		await expect(page.getByRole('heading', { name: 'Confirm your general area' })).toBeVisible({
			timeout: 15_000
		});
		await expect(page.locator('#areaField')).toBeVisible();
		for (const label of STREET_ADDRESS_LABELS) {
			await expect(page.getByLabel(label)).toHaveCount(0);
		}
		await expect(page.getByRole('note')).toContainText(
			'exact address is never displayed or stored'
		);

		const apiRes = await page.request.get(`/api/provider/profile/${SEED_CORE_PRIMARY_PROFILE_ID}`);
		expect(apiRes.ok()).toBeTruthy();
		const apiBody = (await apiRes.json()) as { data: Record<string, unknown> };
		expect('address' in apiBody.data).toBe(false);
		expect('street' in apiBody.data).toBe(false);
		expect('streetAddress' in apiBody.data).toBe(false);
		expect(apiBody.data.area).toBeTruthy();
	});

	test('TC-PRIV-02b: uploaded photos lose GPS EXIF after processing', async ({ page }) => {
		await signInAsSeedProvider(page);

		const geotagged = await createGeotaggedJpeg();
		const sourceMeta = await sharp(geotagged).metadata();
		expect(sourceMeta.exif?.length).toBeGreaterThan(0);

		await page.goto('/provider/profile/edit');
		await page.locator('main.page[data-form-ready="true"]').waitFor();
		await page.getByRole('heading', { name: 'Photos' }).scrollIntoViewIfNeeded();
		const meBefore = await page.request.get('/api/provider/me/profile');
		expect(meBefore.ok()).toBeTruthy();
		const existingPhotos = (
			(await meBefore.json()) as {
				data: { photos: Array<{ photoId: string; isPrimary: boolean }> };
			}
		).data.photos;
		if (existingPhotos.length >= 12) {
			const removable = existingPhotos.find((photo) => !photo.isPrimary);
			expect(removable, 'the seeded provider must keep its primary photo').toBeDefined();
			const removed = await page.request.delete(
				`/api/provider/profile/photos/${removable!.photoId}`
			);
			expect(removed.ok(), await removed.text()).toBeTruthy();
			await page.reload();
			await page.locator('main.page[data-form-ready="true"]').waitFor();
		}
		const beforeIds = new Set(existingPhotos.map((photo) => photo.photoId));
		await page.getByLabel('Upload profile photo').setInputFiles({
			name: 'studio.jpg',
			mimeType: 'image/jpeg',
			buffer: geotagged
		});
		await expect
			.poll(
				async () => {
					const meRes = await page.request.get('/api/provider/me/profile');
					if (!meRes.ok()) return null;
					const photos = ((await meRes.json()) as { data: { photos: Array<{ photoId: string }> } })
						.data.photos;
					return photos.find((photo) => !beforeIds.has(photo.photoId))?.photoId ?? null;
				},
				{ timeout: 20_000 }
			)
			.toBeTruthy();
		const meRes = await page.request.get('/api/provider/me/profile');
		const meBody = (await meRes.json()) as { data: { photos: Array<{ photoId: string }> } };
		const photoId = meBody.data.photos.find((photo) => !beforeIds.has(photo.photoId))?.photoId;
		expect(photoId).toBeTruthy();

		try {
			const statusRes = await page.request.get(`/api/media/uploads/${photoId}`);
			expect(statusRes.ok()).toBeTruthy();
			const statusBody = (await statusRes.json()) as {
				data: { status: string; variantUrls?: Record<string, string> };
			};
			expect(statusBody.data.status).toBe('ready');
			expect(statusBody.data.variantUrls).toBeTruthy();

			for (const url of Object.values(statusBody.data.variantUrls ?? {})) {
				const mediaRes = await page.request.get(url);
				expect(mediaRes.ok()).toBeTruthy();
				const bytes = Buffer.from(await mediaRes.body());
				const meta = await sharp(bytes).metadata();
				expect(meta.exif).toBeUndefined();
				expect(meta.iptc).toBeUndefined();
				expect(meta.xmp).toBeUndefined();
			}
		} finally {
			const removed = await page.request.delete(`/api/provider/profile/photos/${photoId}`);
			expect(removed.ok(), await removed.text()).toBeTruthy();
		}
	});

	test('provider register and onboarding area step have no critical or serious axe violations', async ({
		page
	}) => {
		await page.goto('/provider/register');
		await assertPrimaryListingLive(page.request);
		let results = await new AxeBuilder({ page }).analyze();
		let serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);

		await signInAsSeedProvider(page);
		await page.goto('/provider/onboarding?step=area&edit=1');
		await expect(page.getByRole('heading', { name: 'Confirm your general area' })).toBeVisible({
			timeout: 15_000
		});
		await assertPrimaryListingLive(page.request);
		results = await new AxeBuilder({ page }).analyze();
		serious = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
		expect(serious).toEqual([]);
	});
});
