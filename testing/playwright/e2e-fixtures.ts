import { test as base, expect } from '@playwright/test';
import { assertLiveRouteGuardClean, attachLiveRouteGuard } from './live-route-guard';

export const test = base.extend({
	page: async ({ page, baseURL }, use, testInfo) => {
		const guard = attachLiveRouteGuard(page, baseURL);
		await use(page);
		assertLiveRouteGuardClean(guard, testInfo);
	}
});

export { expect };
