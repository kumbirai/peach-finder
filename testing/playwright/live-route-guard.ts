import type { Page, Route, TestInfo } from '@playwright/test';
import { isLiveUiE2eEnabled } from '../../src/lib/playwright-env';

export type LiveRouteGuard = { stubbedUrls: string[] };

export function isGuardedAppUrl(url: string, baseURL: string | undefined): boolean {
	try {
		const target = new URL(url);
		const base = baseURL ? new URL(baseURL) : null;
		if (base && target.origin !== base.origin) return false;
		if (!base && target.hostname !== '127.0.0.1' && target.hostname !== 'localhost') {
			return false;
		}
		const path = target.pathname;
		if (path.startsWith('/api/') || path.startsWith('/admin/')) return true;
		return path === '/' || path.startsWith('/provider') || path.startsWith('/messages');
	} catch {
		return false;
	}
}

/** Fail closed when a spec stubs same-origin app traffic under live UI mode. */
export function attachLiveRouteGuard(page: Page, baseURL?: string): LiveRouteGuard {
	const guard: LiveRouteGuard = { stubbedUrls: [] };
	if (!isLiveUiE2eEnabled()) return guard;

	const nativeRoute = page.route.bind(page);
	page.route = async (url, handler, options) => {
		return nativeRoute(
			url,
			async (route: Route, request) => {
				if (typeof handler !== 'function') {
					await route.continue();
					return;
				}
				const fulfill = route.fulfill.bind(route);
				route.fulfill = async (overrides) => {
					if (isGuardedAppUrl(request.url(), baseURL)) {
						guard.stubbedUrls.push(request.url());
					}
					return fulfill(overrides);
				};
				await handler(route, request);
			},
			options
		);
	};

	return guard;
}

export function assertLiveRouteGuardClean(guard: LiveRouteGuard, testInfo: TestInfo): void {
	if (!isLiveUiE2eEnabled() || guard.stubbedUrls.length === 0) return;
	const urls = [...new Set(guard.stubbedUrls)].join('\n  ');
	throw new Error(
		`Live UI E2E served ${guard.stubbedUrls.length} stubbed response(s) in ${testInfo.title}:\n  ${urls}`
	);
}
