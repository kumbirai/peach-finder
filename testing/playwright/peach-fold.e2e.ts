import { expect, test } from '@playwright/test';
import { waitForAppReady } from './app-ready';

test('Peach Fold publishes brand assets and share metadata', async ({ page, request }) => {
	await page.goto('/');
	await expect(page.locator('.desktop-nav .wordmark img')).toHaveJSProperty('complete', true);
	await expect(page.locator('.desktop-nav .wordmark img')).not.toHaveJSProperty('naturalWidth', 0);
	await expect(page.locator('head meta[property="og:image"]')).toHaveAttribute(
		'content',
		/\/brand\/peach-fold\/social-share\.jpg$/
	);
	await expect(page.locator('head meta[property="og:image"]')).toHaveCount(1);
	await expect(page.locator('head meta[name="theme-color"]')).toHaveAttribute('content', '#F8F2E8');

	const manifest = await request.get('/manifest.webmanifest');
	expect(manifest.ok()).toBe(true);
	const { icons } = await manifest.json();
	expect(icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(['192x192', '512x512']);
	for (const icon of icons) {
		expect((await request.get(icon.src)).ok()).toBe(true);
	}
});

test('narrow mobile empty results retain labelled controls and the shared icons', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 720 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/?q=qzxvpeachfoldunmatched');
	await expect(page.getByTestId('empty-search-state')).toBeVisible();
	await expect(
		page.locator('.mobile-header').getByRole('link', { name: 'Peach Finder home' })
	).toBeVisible();
	await expect(
		page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Messages' })
	).toBeVisible();
	const icon = page.getByTestId('empty-search-state').locator('svg use');
	await expect(icon).toHaveAttribute('href', /#search$/);
	const spriteUrl = (await icon.getAttribute('href'))?.split('#')[0] ?? '';
	expect(await (await page.request.get(spriteUrl)).text()).toContain('id="search"');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('admin login and not-found surfaces use the chosen brand', async ({ page }) => {
	await page.goto('/admin/login');
	await expect(
		page.locator('[data-admin-ink-strip]').getByRole('link', { name: 'Peach Finder Admin' })
	).toBeVisible();
	await expect(page.locator('[data-admin-ink-strip] img')).not.toHaveJSProperty('naturalWidth', 0);
	const missing = await page.goto('/peach-fold-not-found');
	expect(missing?.status()).toBe(404);
	await expect(page.getByTestId('error-page')).toBeVisible();
	await expect(
		page.getByTestId('error-page').getByRole('link', { name: 'Search therapists' })
	).toBeVisible();
});

for (const path of ['/', '/massage-therapists/pretoria']) {
	test(`applied filters on ${path} have a shared removal control`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 800 });
		await page.goto(`${path}?verified=1`);
		const chip = page.getByTestId('applied-filter-summary').getByRole('link', {
			name: 'Verified only, remove filter'
		});
		await expect(chip).toBeVisible();
		await expect(chip).toHaveText('Verified only');
		expect((await chip.boundingBox())?.height).toBeGreaterThanOrEqual(44);
		await chip.click();
		await expect(page.getByTestId('applied-filter-summary')).toHaveCount(0);
	});
}

test('a trust explanation fits at 320px and returns keyboard focus', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto('/massage-therapists/pretoria');
	await waitForAppReady(page);
	const badge = page.getByRole('button', { name: 'Identity verified' }).first();
	await badge.focus();
	await badge.press('Enter');
	await expect(badge).toHaveAttribute('aria-expanded', 'true');
	const explanation = page.locator(`[id="${await badge.getAttribute('aria-controls')}"]`);
	await expect(explanation.getByRole('link', { name: 'Learn more' })).toBeVisible();
	expect(
		await explanation.evaluate((element) => element.getBoundingClientRect().right)
	).toBeLessThanOrEqual(320);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
	await badge.press('Tab');
	await expect(explanation.getByRole('link', { name: 'Learn more' })).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(explanation).toBeHidden();
	await expect(badge).toBeFocused();
});

test('the mobile navigation leaves the focused sign-up link visible', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 650 });
	await page.goto('/sign-in');
	await waitForAppReady(page);
	const signUp = page.getByRole('link', { name: 'Create account', exact: true });
	await page.getByRole('link', { name: 'Forgot password?' }).focus();
	await page.keyboard.press('Tab');
	await expect(signUp).toBeFocused();
	const link = await signUp.boundingBox();
	const tabs = await page.locator('nav.tabs').boundingBox();
	expect(link && tabs && link.y + link.height <= tabs.y).toBe(true);
});
