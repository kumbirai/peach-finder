import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import tokens from '../../src/lib/styles/tokens.generated.json' with { type: 'json' };
import { waitForAppReady } from './app-ready';

function hexToRgb(hex: string): string {
	const value = hex.replace('#', '');
	const r = Number.parseInt(value.slice(0, 2), 16);
	const g = Number.parseInt(value.slice(2, 4), 16);
	const b = Number.parseInt(value.slice(4, 6), 16);
	return `rgb(${r}, ${g}, ${b})`;
}
import { assertPrimaryListingLive, assertSearchContainsProfile } from './live-backend-assert';
import { showMoreUntil } from './show-more-until';

const NOMSA_PROFILE_ID = '01900000-0000-7000-8000-000000000104';

test.describe('homepage smoke', () => {
	test('renders the SSR homepage with design-system tokens', async ({ page }) => {
		const response = await page.goto('/');
		expect(response?.ok()).toBe(true);
		await expect(page.getByRole('heading', { level: 1 })).toContainText(
			'Find a massage therapist, right now.'
		);
		const cream = await page.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor);
		expect(cream).toBe(hexToRgb(tokens.colors.cream));
		await expect(page.locator('[data-admin-ink-strip]')).toHaveCount(0);
		const html = await page.content();
		expect(html).toContain('Find a massage therapist, right now');
		await assertPrimaryListingLive(page.request);
		await assertSearchContainsProfile(page.request, NOMSA_PROFILE_ID, '?q=Nomsa');
		await showMoreUntil(
			page,
			page.getByRole('heading', { name: /^(More therapists|Therapists)$/ })
		);
		await expect(page.locator('article.card').filter({ hasText: 'Amara T.' })).toBeVisible();
		await page.goto('/?q=Nomsa');
		await expect(page.locator('article.card').filter({ hasText: 'Nomsa P.' })).toBeVisible({
			timeout: 15_000
		});
	});

	test('restores loaded result pages after Back', async ({ page }) => {
		await page.goto('/?limit=4');
		await waitForAppReady(page);
		await expect(page.locator('article.card').first()).toBeVisible();
		const before = await page.locator('article.card').count();
		const loadMore = page.getByRole('link', { name: 'Show more therapists' });
		await expect(loadMore).toBeVisible();
		await loadMore.click();
		await expect
			.poll(async () => page.locator('article.card').count(), { timeout: 15_000 })
			.toBeGreaterThan(before);
		const after = await page.locator('article.card').count();
		await page.locator('article.card').first().getByRole('link').first().click();
		await expect(page).toHaveURL(/\/provider\//);
		await page.goBack();
		await expect(page).toHaveURL(/\/\?limit=4$/);
		await expect.poll(async () => page.locator('article.card').count()).toBe(after);
	});

	test('has no critical or serious axe violations', async ({ page }) => {
		await page.goto('/');
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
