import { expect, test } from './e2e-fixtures';
import { SEED_CORE_PRIMARY_PROFILE_ID } from '../../scripts/seed-core';
import { registerAndVerifySeeker } from './seeker-session';
import { dispatchNotifications } from './notifications-dev';
import { setNotificationPreferenceToggle } from './notifications-ui';

test.describe('US-NOTIF-02 channel preferences (live stack)', () => {
	test('TC-NOTIF-02a-live: non-essential opt-out honored via API and profile UI', async ({
		page
	}) => {
		const email = `e2e-notif-pref-${Date.now()}@example.com`;
		await registerAndVerifySeeker(page, page.request, email, 'password123', 'Pref Seeker');

		await page.goto('/profile');
		const preferences = page.getByRole('region', { name: 'Notifications', exact: true });
		await expect(preferences.getByRole('heading', { name: 'Notifications' })).toBeVisible();
		await expect(preferences.getByTestId('notif-always-on')).toContainText(
			"We'll always send account, safety and billing notices"
		);

		await setNotificationPreferenceToggle(page, 'new_message', 'in_app', false);

		const prefsRes = await page.request.get('/api/notifications/preferences');
		expect(prefsRes.ok()).toBeTruthy();
		const prefsBody = (await prefsRes.json()) as {
			data: {
				categories: Array<{
					id: string;
					channels: Array<{ id: string; enabled: boolean }>;
				}>;
			};
		};
		const newMessage = prefsBody.data.categories.find((category) => category.id === 'new_message');
		expect(newMessage?.channels.find((channel) => channel.id === 'in_app')?.enabled).toBe(false);
		expect(newMessage?.channels.find((channel) => channel.id === 'email')?.enabled).toBe(true);

		await page.reload();
		const inAppToggle = page.getByTestId('notif-toggle-new_message-in_app');
		await expect(inAppToggle).toHaveAttribute('aria-checked', 'false');
		await expect(page.getByTestId('notif-toggle-new_message-email')).toHaveAttribute(
			'aria-checked',
			'true'
		);
	});

	test('TC-NOTIF-02b-live: essential notices stay always on; seekers see only their categories', async ({
		page
	}) => {
		const email = `e2e-notif-essential-${Date.now()}@example.com`;
		await registerAndVerifySeeker(page, page.request, email, 'password123', 'Essential Seeker');

		await page.goto('/profile');
		await expect(page.getByTestId('notif-always-on')).toContainText(
			"We'll always send account, safety and billing notices"
		);
		await expect(page.getByTestId('notif-toggle-new_message-in_app')).toBeVisible();
		await expect(page.getByTestId('notif-toggle-new_message-push')).toHaveCount(0);
		await expect(page.getByTestId('notif-toggle-report_resolution-in_app')).toBeVisible();
		await expect(page.getByTestId('notif-toggle-account_welcome-email')).toBeVisible();
		for (const providerOnly of [
			'availability_expiry_warning',
			'review_received',
			'billing_payment'
		]) {
			await expect(page.locator(`[data-testid^="notif-toggle-${providerOnly}-"]`)).toHaveCount(0);
		}

		// Contract: essential billing preferences cannot be disabled (no seeker UI toggle exists).
		const rejectRes = await page.request.put('/api/notifications/preferences', {
			data: {
				updates: [{ category: 'billing_payment', channel: 'email', enabled: false }]
			}
		});
		expect(rejectRes.status()).toBe(422);
	});

	test('TC-NOTIF-02a-live-dispatch: report receipt still delivers after silencing new messages', async ({
		page
	}) => {
		const email = `e2e-notif-dispatch-${Date.now()}@example.com`;
		await registerAndVerifySeeker(page, page.request, email, 'password123', 'Dispatch Seeker');

		await page.goto('/profile');
		await setNotificationPreferenceToggle(page, 'new_message', 'in_app', false);

		const prefsRes = await page.request.get('/api/notifications/preferences');
		expect(prefsRes.ok()).toBeTruthy();
		const prefsBody = (await prefsRes.json()) as {
			data: {
				categories: Array<{
					id: string;
					channels: Array<{ id: string; enabled: boolean }>;
				}>;
			};
		};
		const newMessage = prefsBody.data.categories.find((category) => category.id === 'new_message');
		expect(newMessage?.channels.find((channel) => channel.id === 'in_app')?.enabled).toBe(false);

		await page.goto(`/provider/${SEED_CORE_PRIMARY_PROFILE_ID}/report`);
		const reportPost = page.waitForResponse(
			(res) =>
				res.url().includes('/api/trust/reports') &&
				res.request().method() === 'POST' &&
				res.status() === 201
		);
		await page.getByRole('radio', { name: 'Spam or scam' }).check();
		await page.getByRole('button', { name: 'Submit report' }).click();
		expect((await reportPost).ok()).toBeTruthy();
		await expect(page.getByText(/Report submitted/i)).toBeVisible();

		await expect
			.poll(
				async () => {
					await dispatchNotifications(page.request);
					const notifRes = await page.request.get('/api/notifications/in-app');
					if (!notifRes.ok()) return false;
					const notifBody = (await notifRes.json()) as {
						data: Array<{ category: string }>;
					};
					return notifBody.data.some((n) => n.category === 'report_receipt');
				},
				{ timeout: 20_000 }
			)
			.toBe(true);
	});
});
