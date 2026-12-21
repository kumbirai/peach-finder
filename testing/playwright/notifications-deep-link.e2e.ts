import { expect, test } from './e2e-fixtures';
import { restorePrimaryListing } from './restore-primary-listing';
import {
	SEED_CORE_PRIMARY_PROFILE_ID,
	SEED_DUAL_ROLE_EMAIL,
	SEED_DUAL_ROLE_PASSWORD
} from '../../scripts/seed-core';
import {
	SEED_SAFE02_AMARA_EMAIL,
	SEED_SAFE02_AMARA_PASSWORD
} from '../../scripts/seed-blocking-constants';
import { completeSignInIfNeeded } from './sign-in-flow';
import { openThreadWithProvider } from './messaging-ui';
import {
	clearUnreadNewMessageNotifications,
	dispatchNotifications,
	flushNotificationBatches,
	markInAppNotificationsRead
} from './notifications-dev';
import { ensurePairUnblockedViaProfile } from './trust-ui';

test.describe('US-NOTIF-04 every notification lands me where I act (live stack)', () => {
	test('TC-NOTIF-04a-live: message and billing notifications deep-link to thread and billing', async ({
		browser
	}) => {
		test.setTimeout(180_000);
		await restorePrimaryListing(browser);

		const prepContext = await browser.newContext();
		const reseedBlocking = await prepContext.request.post('/api/dev/reseed-blocking');
		expect(reseedBlocking.ok(), await reseedBlocking.text()).toBeTruthy();
		await prepContext.close();

		const seekerContext = await browser.newContext();
		const providerContext = await browser.newContext();
		const seekerPage = await seekerContext.newPage();
		const providerPage = await providerContext.newPage();

		await completeSignInIfNeeded(
			seekerPage,
			SEED_DUAL_ROLE_EMAIL,
			SEED_DUAL_ROLE_PASSWORD,
			'/profile'
		);
		await completeSignInIfNeeded(
			providerPage,
			SEED_SAFE02_AMARA_EMAIL,
			SEED_SAFE02_AMARA_PASSWORD,
			'/profile'
		);

		await ensurePairUnblockedViaProfile(seekerPage, providerPage);

		await flushNotificationBatches(providerPage.request);
		await flushNotificationBatches(seekerPage.request);
		await markInAppNotificationsRead(providerPage.request);
		await markInAppNotificationsRead(seekerPage.request);
		await clearUnreadNewMessageNotifications(providerPage.request);

		const threadId = await openThreadWithProvider(
			seekerPage,
			SEED_CORE_PRIMARY_PROFILE_ID,
			'Deep link e2e message'
		);

		let messageNotification:
			| {
					id: string;
					category: string;
					deepLinkPath: string;
					actionLabel: string;
					openHref: string;
			  }
			| undefined;
		for (let attempt = 0; attempt < 24; attempt++) {
			await dispatchNotifications(seekerPage.request);
			await dispatchNotifications(providerPage.request);
			const providerNotifRes = await providerPage.request.get('/api/notifications/in-app?limit=50');
			expect(providerNotifRes.ok()).toBeTruthy();
			const providerNotifBody = (await providerNotifRes.json()) as {
				data: Array<{
					id: string;
					category: string;
					deepLinkPath: string;
					actionLabel: string;
					openHref: string;
				}>;
			};
			messageNotification = providerNotifBody.data.find(
				(row) => row.category === 'new_message' && row.deepLinkPath === `/messages/${threadId}`
			);
			if (messageNotification) break;
			await new Promise((resolve) => setTimeout(resolve, 500));
		}
		expect(messageNotification).toBeTruthy();
		expect(messageNotification?.actionLabel).toBe('Open thread');

		await providerPage.goto('/profile');
		const messageCard = providerPage.locator(
			`[data-testid="in-app-notification-${messageNotification!.id}"]`
		);
		await expect(messageCard).toBeVisible({ timeout: 15_000 });
		await expect(messageCard).toHaveAttribute('data-deep-link-path', `/messages/${threadId}`);
		await expect(messageCard.getByText('Open thread')).toBeVisible();

		await messageCard.click();
		await expect(providerPage).toHaveURL(new RegExp(`/messages/${threadId}`), { timeout: 15_000 });

		const messageOpenRes = await providerPage.request.get(messageNotification!.openHref, {
			maxRedirects: 0
		});
		expect(messageOpenRes.status()).toBe(303);
		expect(messageOpenRes.headers().location).toBe(`/messages/${threadId}`);

		const threadMessagesRes = await providerPage.request.get(
			`/api/messaging/threads/${threadId}/messages`
		);
		expect(threadMessagesRes.ok(), await threadMessagesRes.text()).toBeTruthy();

		const paidSeed = await seekerPage.request.post('/api/dev/billing-paid-listing', { data: {} });
		expect(paidSeed.ok(), await paidSeed.text()).toBeTruthy();

		const trialEndsAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
		const graceSeed = await seekerPage.request.post('/api/dev/billing-seed-lifecycle', {
			data: { state: 'free_listed', trialEndsAt }
		});
		expect(graceSeed.ok(), await graceSeed.text()).toBeTruthy();

		const trialDispatch = await seekerPage.request.post('/api/dev/trial-ending-dispatch', {
			data: {}
		});
		expect(trialDispatch.ok(), await trialDispatch.text()).toBeTruthy();

		let billingNotification:
			| {
					id: string;
					category: string;
					deepLinkPath: string;
					actionLabel: string;
					openHref: string;
			  }
			| undefined;
		for (let attempt = 0; attempt < 12; attempt++) {
			await dispatchNotifications(seekerPage.request);
			const billingNotifRes = await seekerPage.request.get('/api/notifications/in-app?limit=50');
			expect(billingNotifRes.ok()).toBeTruthy();
			const billingNotifBody = (await billingNotifRes.json()) as {
				data: Array<{
					id: string;
					category: string;
					deepLinkPath: string;
					actionLabel: string;
					openHref: string;
				}>;
			};
			billingNotification = billingNotifBody.data.find(
				(row) =>
					row.deepLinkPath === '/provider/billing' &&
					(row.category === 'billing_trial_ending' ||
						row.category === 'billing_payment' ||
						row.category === 'billing_grace')
			);
			if (billingNotification) break;
			await new Promise((resolve) => setTimeout(resolve, 500));
		}
		expect(billingNotification).toBeTruthy();
		expect(billingNotification?.deepLinkPath).toBe('/provider/billing');
		expect(billingNotification?.actionLabel).toBe('Manage billing');

		await seekerPage.goto('/profile');
		const billingCard = seekerPage.locator(
			`[data-testid="in-app-notification-${billingNotification!.id}"]`
		);
		await expect(billingCard).toBeVisible({ timeout: 15_000 });
		await expect(billingCard.getByText('Manage billing')).toBeVisible();

		const billingOpenRes = await seekerPage.request.get(billingNotification!.openHref, {
			maxRedirects: 0
		});
		expect(billingOpenRes.status()).toBe(303);
		expect(billingOpenRes.headers().location).toBe('/provider/billing');

		const billingStatusRes = await seekerPage.request.get('/api/billing/status');
		expect(billingStatusRes.ok(), await billingStatusRes.text()).toBeTruthy();

		await seekerContext.close();
		await providerContext.close();
	});
});
