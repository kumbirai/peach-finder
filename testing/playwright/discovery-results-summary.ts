import { expect, type Locator, type Page } from '@playwright/test';

/** PF-02 headline on `.results-summary.label` (paginated, local count, or full total). */
export const DISCOVERY_RESULTS_SUMMARY =
	/^(Showing \d+ of \d+ therapists?|\d+ therapists? near .+|No matching therapists within the local area near .+|No matching therapists within \d+ km near .+\. Showing therapists farther away\.|\d+ therapists?)$/i;

export function discoveryResultsSummaryLocator(page: Page): Locator {
	return page.locator('p.results-summary.label[role="status"]').first();
}

export async function expectDiscoveryResultsSummary(page: Page): Promise<void> {
	const summary = discoveryResultsSummaryLocator(page);
	await expect(summary).toBeVisible();
	await expect(summary).toHaveText(DISCOVERY_RESULTS_SUMMARY);
}
