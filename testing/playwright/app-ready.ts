import type { Page } from '@playwright/test';

/** Client event handlers are attached only after Svelte hydrates. */
export async function waitForAppReady(page: Page): Promise<void> {
	await page.locator('html[data-app-ready="true"]').waitFor();
}
