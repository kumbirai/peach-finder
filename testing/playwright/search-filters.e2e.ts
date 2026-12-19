import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
	SEED_CORE_PRIMARY_PROFILE_ID,
	SEED_CORE_ZERO_REVIEW_DISPLAY_NAME
} from '../../scripts/seed-core';
import { assertPrimaryListingLive, assertSearchContainsProfile } from './live-backend-assert';
import { expectDiscoveryResultsSummary } from './discovery-results-summary';

test.describe('US-DISC-04 filter and refine without losing my place', () => {
	test('search keeps repeated language filters when submitting a query', async ({ page }) => {
		await page.goto('/?lang=en&lang=zu');
		const search = page.getByRole('combobox', { name: 'Search therapists' });
		await search.fill('zzzloremzz');
		await search.press('Enter');
		await expect(page).toHaveURL((url) => url.searchParams.get('q') === 'zzzloremzz');
		expect(new URL(page.url()).searchParams.getAll('lang')).toEqual(['en', 'zu']);
		await expect(page.getByRole('link', { name: 'Clear search' })).toBeVisible();
	});

	test('TC-PF-08: mobile filter drawer keeps chips reachable', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto('/');
		const drawer = page.getByTestId('mobile-filter-drawer');
		await expect(drawer).toBeVisible();
		await expect(page.getByTestId('desktop-filter-panel')).toBeHidden();
		await drawer.locator('summary').click();
		await page.getByRole('link', { name: 'Speaks isiZulu' }).click();
		await expect(page).toHaveURL(/lang=zu/);
	});

	test('TC-DISC-04a: combined price, language, and rating filters update results without reload', async ({
		page
	}) => {
		await page.goto('/');
		const initialCount = await page.locator('article.card').count();
		expect(initialCount).toBeGreaterThan(0);

		await page.getByRole('link', { name: 'Speaks isiZulu' }).click();
		await expect(page).toHaveURL(/lang=zu/);
		await expectDiscoveryResultsSummary(page);

		await page.getByRole('link', { name: '4.8+ rated' }).click();
		await expect(page).toHaveURL(/minRating=4\.8/);

		await page.getByRole('link', { name: 'Under R400' }).click();
		await expect(page).toHaveURL(/priceMax=40000/);

		const filteredCount = await page.locator('article.card').count();
		expect(filteredCount).toBeLessThanOrEqual(initialCount);
		await assertPrimaryListingLive(page.request);
		const filteredSearch = await page.request.get(
			'/api/discovery/search?lang=zu&minRating=4.8&priceMax=40000'
		);
		expect(filteredSearch.ok()).toBeTruthy();
		const filteredBody = (await filteredSearch.json()) as { data: unknown[] };
		expect(Array.isArray(filteredBody.data)).toBe(true);
		expect(filteredBody.data.length).toBeLessThanOrEqual(initialCount);
	});

	test('TC-DISC-04b: active filters render as removable chips', async ({ page }) => {
		await page.goto('/?verified=1&lang=zu');
		const summary = page.getByTestId('applied-filter-summary');
		const verifiedApplied = summary.getByRole('link', { name: /Verified only.*remove/i });
		const zuluApplied = summary.getByRole('link', { name: /Speaks isiZulu.*remove/i });
		await expect(verifiedApplied).toBeVisible();
		await expect(zuluApplied).toBeVisible();

		await zuluApplied.click();
		await expect(page).toHaveURL(/verified=1/);
		await expect(page).not.toHaveURL(/lang=zu/);
		await expect(summary.getByRole('link', { name: /Speaks isiZulu/i })).toHaveCount(0);
		const zuluFilter = page
			.getByTestId('desktop-filter-panel')
			.getByRole('link', { name: 'Speaks isiZulu', exact: true });
		await expect(zuluFilter).toBeVisible();
		await expect(zuluFilter).not.toHaveClass(/chip-selected/);
		await expect(
			page
				.getByTestId('desktop-filter-panel')
				.getByRole('link', { name: /Selected Verified only/i })
		).toHaveClass(/chip-selected/);
		await assertSearchContainsProfile(page.request, SEED_CORE_PRIMARY_PROFILE_ID, '?verified=1');
	});

	test('TC-DISC-04c: zero-review providers show neutral copy and are excluded by rating filter', async ({
		page
	}) => {
		await page.goto('/');
		const unratedCard = page
			.locator('article.card')
			.filter({ hasText: SEED_CORE_ZERO_REVIEW_DISPLAY_NAME });
		await expect(unratedCard).toContainText('No reviews yet');
		await expect(unratedCard.locator('.rating')).toHaveCount(0);

		await page.goto('/?minRating=4');
		await expect(page.locator('article.card').first()).toBeVisible();
		await expect(
			page.locator('article.card').filter({ hasText: SEED_CORE_ZERO_REVIEW_DISPLAY_NAME })
		).toHaveCount(0);
		await assertSearchContainsProfile(page.request, SEED_CORE_PRIMARY_PROFILE_ID, '?minRating=4');
	});

	test('TC-DISC-VIS-03: filter chips invert to ink background when selected', async ({ page }) => {
		await page.goto('/?verified=1');
		const chip = page
			.getByTestId('desktop-filter-panel')
			.getByRole('link', { name: /Selected Verified only/i });
		await expect(chip).toHaveClass(/chip-selected/);
	});

	test('has no critical or serious axe violations with active filters', async ({ page }) => {
		await page.goto('/?verified=1&lang=zu&minRating=4');
		await assertSearchContainsProfile(page.request, SEED_CORE_PRIMARY_PROFILE_ID, '?verified=1');
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
