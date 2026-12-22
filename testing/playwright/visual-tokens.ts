import { expect, type Page } from '@playwright/test';
import { isMulberryFocusColor, isMulberryShadow } from '../../src/lib/design/palette';
import { assertPrimaryListingLive } from './live-backend-assert';

export async function assertOneSerifAndNoAdminInk(page: Page): Promise<void> {
	const h1Family = await page
		.getByRole('heading', { level: 1 })
		.evaluate((el) => getComputedStyle(el).fontFamily);
	expect(h1Family).toMatch(/Peach Fold Serif/i);
	const bodyFamily = await page.locator('body').evaluate((el) => getComputedStyle(el).fontFamily);
	expect(bodyFamily).toMatch(/Lato/i);
	await expect(page.locator('[data-admin-ink-strip]')).toHaveCount(0);
}

// Result-card CTAs are secondary so the profile's Message stays the single primary action.
export async function assertPillCtaTouchTarget(page: Page): Promise<void> {
	const cta = page
		.locator(
			'a.btn-primary:visible, button.btn-primary:visible, a.btn-secondary:visible, button.btn-secondary:visible'
		)
		.first();
	await expect(cta).toBeVisible();
	const box = await cta.boundingBox();
	expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
	const radius = await cta.evaluate((el) => getComputedStyle(el).borderRadius);
	expect(parseFloat(radius) >= 999 || radius.includes('999')).toBe(true);
}

export async function assertWarmCardShadow(page: Page): Promise<void> {
	const card = page.locator('article.card, .card').first();
	if ((await card.count()) === 0) return;
	await expect(card).toBeVisible();
	const shadow = await card.evaluate((el) => getComputedStyle(el).boxShadow);
	expect(isMulberryShadow(shadow), shadow).toBe(true);
}

export async function assertMulberryFocusRing(page: Page): Promise<void> {
	const target = page.locator('a.btn-primary:visible, button.btn-primary:visible').first();
	if ((await target.count()) === 0) return;
	await target.focus();
	const outline = await target.evaluate((el) => getComputedStyle(el).outlineColor);
	expect(isMulberryFocusColor(outline), outline).toBe(true);
}

export async function assertNeverColorAloneOnPills(page: Page): Promise<void> {
	const pill = page.locator('[data-component="availability-pill"]').first();
	if ((await pill.count()) === 0) return;
	await expect(pill.locator('.text')).toBeVisible();
}

export async function assertSeekSurfaceTokens(page: Page): Promise<void> {
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await assertOneSerifAndNoAdminInk(page);
	await assertPillCtaTouchTarget(page);
	await assertWarmCardShadow(page);
	await assertMulberryFocusRing(page);
	await assertNeverColorAloneOnPills(page);
	await assertPrimaryListingLive(page.request);
}
