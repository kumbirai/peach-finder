import { expect, type Page } from '@playwright/test';

/** Toggles a notification preference on the account page; waits for the saved PUT to succeed. */
export async function setNotificationPreferenceToggle(
	page: Page,
	category: string,
	channel: string,
	enabled: boolean
): Promise<void> {
	const toggle = page.getByTestId(`notif-toggle-${category}-${channel}`);
	await expect(toggle).toBeVisible();
	const checked = (await toggle.getAttribute('aria-checked')) === 'true';
	if (checked === enabled) {
		return;
	}
	const prefsSave = page.waitForResponse(
		(res) =>
			res.url().includes('/api/notifications/preferences') &&
			res.request().method() === 'PUT' &&
			res.ok()
	);
	await toggle.click();
	expect((await prefsSave).ok()).toBeTruthy();
	await expect(toggle).toHaveAttribute('aria-checked', enabled ? 'true' : 'false');
}

/** Opens each in-app notification on the profile page so the server marks them read. */
export async function markAllInAppNotificationsReadViaProfile(page: Page): Promise<void> {
	await page.goto('/profile');
	const items = page.locator('[data-testid^="in-app-notification-"]');
	const count = await items.count();
	for (let index = 0; index < count; index++) {
		const card = items.nth(index).locator('xpath=ancestor::a[1]');
		if (await card.count()) {
			await card.click();
			await page.goBack({ waitUntil: 'domcontentloaded' });
		}
	}
}
