import { expect, type Page } from '@playwright/test';

/** Drives the dashboard availability toggle to the requested state without calling `/api/availability/status`. */
export async function setAvailabilityViaToggle(page: Page, available: boolean): Promise<void> {
	const toggle = page.getByTestId('availability-toggle');
	await expect(toggle).toBeVisible({ timeout: 15_000 });
	const current = (await toggle.getAttribute('data-available')) === 'true';
	if (current === available) {
		return;
	}
	await toggle.click();
	await expect(toggle).toHaveAttribute('data-available', available ? 'true' : 'false', {
		timeout: 15_000
	});
	await expect(toggle).toHaveAttribute('aria-busy', 'false');
}
