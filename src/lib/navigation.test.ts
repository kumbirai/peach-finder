import { describe, expect, it } from 'vitest';
import { navigationFor } from './navigation';

const PROFILE = '01900000-0000-7000-8000-000000000101';

describe('navigationFor', () => {
	it.each([
		['/', 'search'],
		['/massage-therapists/rosebank', 'search'],
		['/provider/register', 'list-practice'],
		['/provider/dashboard', 'provider'],
		['/provider/onboarding', 'provider'],
		['/provider/profile/edit', 'provider'],
		['/provider/billing/payment-method/complete', 'provider'],
		['/provider/verify', 'provider'],
		['/provider/reviews', 'provider'],
		[`/provider/${PROFILE}`, 'search'],
		[`/provider/${PROFILE}/report`, 'search'],
		['/messages', 'messages'],
		['/messages/thread-1', 'messages'],
		[`/messages/compose/${PROFILE}`, 'messages'],
		['/profile', 'account'],
		['/sign-in', 'account'],
		['/terms', null],
		['/privacy', null],
		['/safety', null],
		['/verify-email', null],
		['/forgot-password', 'account']
	])('%s highlights %s', (pathname, current) => {
		expect(navigationFor(pathname).current).toBe(current);
	});

	it('gives detail pages a back destination and keeps it off top-level pages', () => {
		expect(navigationFor(`/provider/${PROFILE}`).backHref).toBe('/');
		expect(navigationFor(`/provider/${PROFILE}/review`).backHref).toBe(`/provider/${PROFILE}`);
		expect(navigationFor(`/messages/compose/${PROFILE}`).backHref).toBe(`/provider/${PROFILE}`);
		expect(navigationFor('/provider/billing').backHref).toBe('/provider/dashboard');
		for (const top of ['/', '/messages', '/provider/dashboard', '/profile']) {
			expect(navigationFor(top).backHref).toBeNull();
		}
	});

	it('hides the tab bar where the page owns the bottom edge', () => {
		expect(navigationFor('/messages/thread-1').hideTabs).toBe(true);
		expect(navigationFor(`/messages/compose/${PROFILE}`).hideTabs).toBe(true);
		expect(navigationFor(`/provider/${PROFILE}`).hideTabs).toBe(true);
		expect(navigationFor('/messages').hideTabs).toBe(false);
	});

	it('lets a conversation bring its own mobile header', () => {
		expect(navigationFor('/messages/thread-1')).toMatchObject({
			chrome: 'focus',
			backHref: null,
			hideTabs: true,
			footerVariant: 'minimal'
		});
	});

	it('uses a compact footer on account flows and minimal footer on focus screens', () => {
		expect(navigationFor('/sign-in').footerVariant).toBe('compact');
		expect(navigationFor('/profile').footerVariant).toBe('compact');
		expect(navigationFor('/forgot-password').footerVariant).toBe('compact');
		expect(navigationFor(`/messages/compose/${PROFILE}`).footerVariant).toBe('minimal');
	});

	it('leaves the admin console to its own chrome', () => {
		expect(navigationFor('/admin').chrome).toBe('none');
		expect(navigationFor('/admin/reports').chrome).toBe('none');
		expect(navigationFor('/administer').chrome).toBe('app');
	});
});
