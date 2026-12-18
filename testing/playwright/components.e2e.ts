import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { assertPrimaryListingLive } from './live-backend-assert';

test.describe('component gallery', () => {
	test('shows primitives with never-color-alone signals', async ({ page }) => {
		await page.goto('/dev/components');
		const pill = page.locator('[data-component="availability-pill"]');
		await expect(pill).toBeVisible();
		await expect(pill.locator('.text')).toHaveText('Available now');
		const badge = page.locator('[data-kind="verified"]');
		await expect(badge).toBeVisible();
		await expect(badge.locator('.text')).toHaveText('Identity verified');
		await expect(badge).toHaveRole('button');
		await badge.click();
		await expect(badge.locator('..').locator('a.learn-more')).toHaveAttribute('href', '/safety');
		const activeWeek = page.locator('[data-kind="active-week"]');
		await expect(activeWeek).toBeVisible();
		await expect(activeWeek.locator('.text')).toHaveText('Active this week');
		await expect(activeWeek).toHaveRole('button');
		await activeWeek.click();
		await expect(activeWeek.locator('..').locator('a.learn-more')).toHaveAttribute(
			'href',
			'/safety'
		);
		const tooltipShadow = await badge.evaluate((el) => {
			const tip = document.getElementById(el.getAttribute('aria-controls') ?? '');
			if (!tip) return 'none';
			const previousDisplay = tip.style.display;
			tip.style.display = 'block';
			const shadow = getComputedStyle(tip).boxShadow;
			tip.style.display = previousDisplay;
			return shadow;
		});
		expect(tooltipShadow).not.toBe('none');
		expect(tooltipShadow).toMatch(/73,\s*39,\s*57/);
		await expect(page.locator('[data-admin-ink-strip]')).toHaveCount(0);
	});

	test('disables availability pulse under reduced motion', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/dev/components');
		const animation = await page
			.locator('[data-component="availability-pill"] .dot')
			.evaluate((el) => getComputedStyle(el).animationName);
		expect(animation === 'none' || animation === '').toBe(true);
	});

	test('has no critical or serious axe violations', async ({ page }) => {
		await page.goto('/dev/components');
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
