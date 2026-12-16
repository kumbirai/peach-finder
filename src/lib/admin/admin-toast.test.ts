import { afterEach, describe, expect, it, vi } from 'vitest';
import { dismissAdminToast, showAdminToast, subscribeAdminToast } from './admin-toast';

describe('admin toast', () => {
	afterEach(() => {
		dismissAdminToast();
		vi.useRealTimers();
	});

	it('publishes one status message and clears it', () => {
		const seen: string[] = [];
		const stop = subscribeAdminToast((toast) => {
			if (toast) seen.push(toast.message);
		});
		showAdminToast('Report dismissed', { href: '/admin/audit', label: 'View audit' });
		expect(seen.at(-1)).toBe('Report dismissed');
		dismissAdminToast();
		stop();
	});

	it('drops the message after ten seconds', () => {
		vi.useFakeTimers();
		let latest: string | null = 'pending';
		subscribeAdminToast((toast) => {
			latest = toast?.message ?? null;
		});
		showAdminToast('Lerato K. approved');
		expect(latest).toBe('Lerato K. approved');
		vi.advanceTimersByTime(10_000);
		expect(latest).toBeNull();
	});
});
