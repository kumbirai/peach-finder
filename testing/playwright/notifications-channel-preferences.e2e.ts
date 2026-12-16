import { expect, test } from '@playwright/test';
import { SEED_CORE_PRIMARY_PROFILE_ID } from '../../scripts/seed-core';

async function fetchDevVerificationToken(
	request: import('@playwright/test').APIRequestContext,
	email: string
): Promise<string> {
	for (let attempt = 0; attempt < 20; attempt++) {
		const tokenRes = await request.post('/api/dev/verification-token', { data: { email } });
		if (tokenRes.ok()) {
			const { data } = (await tokenRes.json()) as { data: { token: string } };
			return data.token;
		}
		await new Promise((resolve) => setTimeout(resolve, 250));
	}
	throw new Error(`Dev verification token unavailable for ${email}`);
}

async function registerAndVerifySeeker(
	page: import('@playwright/test').Page,
	request: import('@playwright/test').APIRequestContext,
	email: string,
	password: string,
	name: string
) {
	await page.goto('/sign-in?flow=sign-up&returnTo=/profile');
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Your name').fill(name);
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.locator('input[name="acceptedTerms"]').check();
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page).toHaveURL((url) => url.pathname === '/profile', { timeout: 15_000 });

	const token = await fetchDevVerificationToken(request, email);
	await page.goto(`/verify-email?token=${token}&returnTo=/profile`);
	await page.getByRole('button', { name: 'Verify email' }).click();
	await expect(page).toHaveURL((url) => url.pathname === '/profile', { timeout: 15_000 });
}

test.describe('US-NOTIF-02 channel preferences (live stack)', () => {
	test('TC-NOTIF-02a-live: non-essential opt-out honored via API and profile UI', async ({
		page
	}) => {
		const email = `e2e-notif-pref-${Date.now()}@example.com`;
		await registerAndVerifySeeker(page, page.request, email, 'password123', 'Pref Seeker');

		const preferences = page.getByRole('region', { name: 'Notifications', exact: true });
		await expect(preferences.getByRole('heading', { name: 'Notifications' })).toBeVisible();
		await expect(preferences.getByTestId('notif-always-on')).toContainText(
			"We'll always send account, safety and billing notices"
		);

		const disablePush = await page.request.put('/api/notifications/preferences', {
			data: {
				updates: [{ category: 'new_message', channel: 'push', enabled: false }]
			}
		});
		expect(disablePush.ok()).toBeTruthy();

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
		expect(newMessage?.channels.find((channel) => channel.id === 'push')?.enabled).toBe(false);
		expect(newMessage?.channels.find((channel) => channel.id === 'email')?.enabled).toBe(true);
		expect(newMessage?.channels.find((channel) => channel.id === 'in_app')?.enabled).toBe(true);

		await page.reload();
		const pushToggle = page.getByTestId('notif-toggle-new_message-push');
		await expect(pushToggle).toHaveAttribute('aria-checked', 'false');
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
		await expect(page.getByTestId('notif-toggle-new_message-push')).toBeVisible();
		await expect(page.getByTestId('notif-toggle-report_resolution-in_app')).toBeVisible();
		await expect(page.getByTestId('notif-toggle-account_welcome-email')).toBeVisible();
		for (const providerOnly of [
			'availability_expiry_warning',
			'review_received',
			'billing_payment'
		]) {
			await expect(page.locator(`[data-testid^="notif-toggle-${providerOnly}-"]`)).toHaveCount(0);
		}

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
		const inAppToggle = page.getByTestId('notif-toggle-new_message-in_app');
		await expect(inAppToggle).toHaveAttribute('aria-checked', 'true');
		const prefsSave = page.waitForResponse(
			(res) =>
				res.url().includes('/api/notifications/preferences') &&
				res.request().method() === 'PUT' &&
				res.ok()
		);
		await inAppToggle.click();
		expect((await prefsSave).ok()).toBeTruthy();
		await expect(inAppToggle).toHaveAttribute('aria-checked', 'false');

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
					const dispatchRes = await page.request.post('/api/dev/notification-dispatch');
					if (!dispatchRes.ok()) return false;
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
