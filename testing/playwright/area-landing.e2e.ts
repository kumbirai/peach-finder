import { expect, test } from './e2e-fixtures';
import { SEED_CORE_PRIMARY_PROFILE_ID } from '../../scripts/seed-core';
import { assertPrimaryListingLive } from './live-backend-assert';

test.describe('area landing pages (SEO)', () => {
	test('rosebank landing shows therapists and canonical URL', async ({ page, request }) => {
		await assertPrimaryListingLive(request);

		await page.goto('/massage-therapists/rosebank');
		await expect(page.getByRole('heading', { level: 1 })).toContainText(
			'Massage therapists in Rosebank'
		);

		await expect(page.locator('.intro .lede')).toContainText('northern suburbs');
		await expect(
			page.getByRole('heading', { level: 2, name: /Common questions about massage in Rosebank/i })
		).toBeVisible();

		const canonical = page.locator('link[rel="canonical"]');
		await expect(canonical).toHaveAttribute('href', /\/massage-therapists\/rosebank$/);

		await expect(
			page.locator(`a.profile-link[href="/provider/${SEED_CORE_PRIMARY_PROFILE_ID}"]`).first()
		).toBeVisible({ timeout: 15_000 });
	});

	test('legacy homepage area query redirects to area landing', async ({ page, request }) => {
		await assertPrimaryListingLive(request);

		await page.goto('/?area=rosebank&near=1');
		await expect(page).toHaveURL(/\/massage-therapists\/rosebank$/);
	});

	test('filtered homepage area query preserves filters on landing URL', async ({
		page,
		request
	}) => {
		await assertPrimaryListingLive(request);

		await page.goto('/?area=rosebank&verified=1');
		await expect(page).toHaveURL(/\/massage-therapists\/rosebank\?verified=1/);
	});

	test('clearing proximity on area landing returns to the homepage with filters', async ({
		page,
		request
	}) => {
		await assertPrimaryListingLive(request);
		await page.goto('/massage-therapists/rosebank?verified=1');
		await page.getByTestId('proximity-clear').click();
		await expect(page).toHaveURL(
			(url) => url.pathname === '/' && url.searchParams.get('near') === '0'
		);
		await expect(page).toHaveURL(/verified=1/);
	});

	test('unknown area slug returns not found', async ({ page }) => {
		const response = await page.goto('/massage-therapists/not-a-real-slug-xyz');
		expect(response?.status()).toBe(404);
	});
});
