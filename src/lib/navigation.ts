/**
 * App-wide navigation state derived from the URL, so every screen gets the same chrome and the
 * right tab is highlighted without each page wiring it (H-01, H-02).
 */
export type NavSection = 'search' | 'messages' | 'provider' | 'account' | 'list-practice';

export type FooterVariant = 'full' | 'compact' | 'minimal';

export type NavigationConfig = {
	/** The primary destination this page belongs to; null for standalone pages such as legal. */
	current: NavSection | null;
	/**
	 * `app` is the full chrome; `focus` keeps the desktop bar but leaves the mobile header and tabs
	 * to a page that brings its own (a conversation); `none` is for the admin console.
	 */
	chrome: 'app' | 'focus' | 'none';
	/** Where the mobile header's back chevron leads; null shows the wordmark alone. */
	backHref: string | null;
	/** Hide the mobile tab bar where a page owns the bottom edge (composer, contact bar). */
	hideTabs: boolean;
	/** Footer density for conversion-focused and task-focused screens. */
	footerVariant: FooterVariant;
};

const PROVIDER_WORKSPACE = /^\/provider\/(dashboard|onboarding)(\/|$)/;
const PROVIDER_SUBPAGE = /^\/provider\/(profile|billing|verify|reviews)(\/|$)/;
const PUBLIC_PROFILE_ACTION = /^\/provider\/([^/]+)\/(report|review|block)\/?$/;
const PUBLIC_PROFILE = /^\/provider\/([^/]+)\/?$/;
const COMPOSE = /^\/messages\/compose\/([^/]+)\/?$/;
const THREAD = /^\/messages\/([^/]+)\/?$/;

function config(
	current: NavSection | null,
	options: Partial<Omit<NavigationConfig, 'current'>> = {}
): NavigationConfig {
	return {
		current,
		chrome: 'app',
		backHref: null,
		hideTabs: false,
		footerVariant: 'full',
		...options
	};
}

export function navigationFor(pathname: string): NavigationConfig {
	if (pathname === '/admin' || pathname.startsWith('/admin/')) {
		return config(null, { chrome: 'none' });
	}
	if (pathname === '/') return config('search');
	if (pathname.startsWith('/massage-therapists/')) return config('search');
	if (pathname.startsWith('/provider/register')) return config('list-practice');
	if (PROVIDER_WORKSPACE.test(pathname)) return config('provider');
	if (PROVIDER_SUBPAGE.test(pathname)) {
		return config('provider', { backHref: '/provider/dashboard' });
	}
	const profileAction = PUBLIC_PROFILE_ACTION.exec(pathname);
	if (profileAction) return config('search', { backHref: `/provider/${profileAction[1]}` });
	if (PUBLIC_PROFILE.test(pathname)) return config('search', { backHref: '/', hideTabs: true });
	if (pathname === '/messages' || pathname === '/messages/') return config('messages');
	const compose = COMPOSE.exec(pathname);
	if (compose) {
		return config('messages', {
			backHref: `/provider/${compose[1]}`,
			hideTabs: true,
			footerVariant: 'minimal'
		});
	}
	if (THREAD.test(pathname)) {
		return config('messages', { chrome: 'focus', hideTabs: true, footerVariant: 'minimal' });
	}
	if (
		pathname === '/profile' ||
		pathname === '/sign-in' ||
		pathname === '/forgot-password' ||
		pathname.startsWith('/reset-password')
	) {
		return config('account', { footerVariant: 'compact' });
	}
	return config(null);
}
