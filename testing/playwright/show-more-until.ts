import { expect, type Locator, type Page } from '@playwright/test';
import { waitForAppReady } from './app-ready';

/**
 * Homepage browse ranks every available provider first and pages at 20.
 * Section headings and later cards (unavailable, featured-but-away) render
 * only once "Show more" has appended the page that contains them.
 */
export async function showMoreUntil(page: Page, target: Locator, maxClicks = 8): Promise<void> {
	await waitForAppReady(page);
	for (let click = 0; click < maxClicks; click += 1) {
		if (await target.isVisible().catch(() => false)) return;
		const more = page.getByRole('link', { name: 'Show more therapists' });
		await expect(more).toBeVisible();
		const before = await page.locator('article.card').count();
		await more.click();
		await expect
			.poll(async () => page.locator('article.card').count(), { timeout: 15_000 })
			.toBeGreaterThan(before);
	}
	await expect(target).toBeVisible();
}
