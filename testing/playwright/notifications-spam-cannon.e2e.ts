import { expect, test } from './e2e-fixtures';
import { restorePrimaryListing } from './restore-primary-listing';
import {
	SEED_CORE_PRIMARY_PROFILE_ID,
	SEED_DUAL_ROLE_EMAIL,
	SEED_DUAL_ROLE_PASSWORD
} from '../../scripts/seed-core';
import {
	SEED_SAFE02_AMARA_EMAIL,
	SEED_SAFE02_AMARA_PASSWORD,
	SEED_SAFE02_SEEKER_EMAIL,
	SEED_SAFE02_SEEKER_PASSWORD
} from '../../scripts/seed-blocking-constants';
import { completeSignInIfNeeded } from './sign-in-flow';
import {
	attemptPostMessageInThread,
	openThreadWithProvider,
	sendMessageInThread
} from './messaging-ui';
import {
	clearUnreadNewMessageNotifications,
	dispatchNotifications,
	flushNotificationBatches
} from './notifications-dev';
import {
	blockViaThreadSafetyPanel,
	ensurePairUnblockedViaProfile,
	unblockEveryoneOnProfile
} from './trust-ui';

const DUAL_ROLE_DISPLAY_NAME = 'Jordan B.';
const SAFE02_THREAD_ID = '01900000-0000-7000-8000-00000000c311';

test.describe.configure({ mode: 'serial' });

test.describe('US-NOTIF-03 never a spam cannon (live stack)', () => {
	test.beforeAll(async ({ browser }) => {
		await restorePrimaryListing(browser);
	});

	test('TC-NOTIF-03a-live: burst messages collapse to one in-app notification', async ({
		browser
	}) => {
		test.setTimeout(180_000);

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
		await clearUnreadNewMessageNotifications(providerPage.request);

		const threadId = await openThreadWithProvider(
			seekerPage,
			SEED_CORE_PRIMARY_PROFILE_ID,
			'Burst message 1'
		);

		for (let i = 2; i <= 6; i++) {
			await sendMessageInThread(seekerPage, `Burst message ${i}`);
		}

		for (let attempt = 0; attempt < 8; attempt++) {
			await dispatchNotifications(seekerPage.request);
			const beforeFlushRes = await providerPage.request.get('/api/notifications/in-app');
			expect(beforeFlushRes.ok()).toBeTruthy();
			const beforeFlushBody = (await beforeFlushRes.json()) as {
				data: Array<{ category: string; title: string; deepLinkPath: string }>;
			};
			const newMessageRows = beforeFlushBody.data.filter(
				(row) => row.category === 'new_message' && row.deepLinkPath === `/messages/${threadId}`
			);
			if (newMessageRows.length === 1) {
				expect(newMessageRows[0]?.title).toMatch(/New message from/i);
				break;
			}
			if (attempt === 7) {
				expect(newMessageRows).toHaveLength(1);
			}
			await new Promise((resolve) => setTimeout(resolve, 250));
		}

		await flushNotificationBatches(providerPage.request);

		const afterFlushRes = await providerPage.request.get('/api/notifications/in-app');
		expect(afterFlushRes.ok()).toBeTruthy();
		const afterFlushBody = (await afterFlushRes.json()) as {
			data: Array<{ category: string; title: string; deepLinkPath: string }>;
		};
		const collapsed = afterFlushBody.data.find(
			(row) => row.category === 'new_message' && row.deepLinkPath === `/messages/${threadId}`
		);
		expect(collapsed?.title).toBe(`6 new messages from ${DUAL_ROLE_DISPLAY_NAME}`);
		expect(collapsed?.deepLinkPath).toBe(`/messages/${threadId}`);

		await seekerContext.close();

		await providerPage.goto('/profile', { waitUntil: 'domcontentloaded' });
		await expect(providerPage.getByRole('heading', { name: 'Recent notifications' })).toBeVisible();
		await expect(providerPage.getByTestId('in-app-notifications-list')).toBeVisible();
		await expect(
			providerPage.getByText(`6 new messages from ${DUAL_ROLE_DISPLAY_NAME}`)
		).toBeVisible();

		await providerContext.close();
	});

	test('TC-NOTIF-03b-live: block silence prevents new notifications from blocked party', async ({
		browser
	}) => {
		test.setTimeout(90_000);
		await restorePrimaryListing(browser);

		const seekerContext = await browser.newContext();
		const providerContext = await browser.newContext();
		const seekerPage = await seekerContext.newPage();
		const providerPage = await providerContext.newPage();

		try {
			await completeSignInIfNeeded(
				seekerPage,
				SEED_SAFE02_SEEKER_EMAIL,
				SEED_SAFE02_SEEKER_PASSWORD,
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
			await clearUnreadNewMessageNotifications(providerPage.request);

			await seekerPage.goto(`/messages/${SAFE02_THREAD_ID}`);
			await seekerPage.locator('[data-thread-ready="true"]').waitFor();
			await sendMessageInThread(seekerPage, 'Before block');

			await dispatchNotifications(seekerPage.request);

			const beforeBlockRes = await providerPage.request.get('/api/notifications/in-app');
			expect(beforeBlockRes.ok()).toBeTruthy();
			const beforeBlockBody = (await beforeBlockRes.json()) as {
				data: Array<{ category: string; deepLinkPath: string }>;
			};
			const beforeCount = beforeBlockBody.data.filter(
				(row) =>
					row.category === 'new_message' && row.deepLinkPath === `/messages/${SAFE02_THREAD_ID}`
			).length;
			expect(beforeCount).toBeGreaterThanOrEqual(1);

			await providerPage.goto(`/messages/${SAFE02_THREAD_ID}`);
			await providerPage.locator('[data-thread-ready="true"]').waitFor();
			await blockViaThreadSafetyPanel(providerPage);

			expect(
				await attemptPostMessageInThread(
					seekerPage.request,
					SAFE02_THREAD_ID,
					'Should not notify after block'
				)
			).toBe(404);

			await dispatchNotifications(seekerPage.request);

			const afterBlockRes = await providerPage.request.get('/api/notifications/in-app');
			expect(afterBlockRes.ok()).toBeTruthy();
			const afterBlockBody = (await afterBlockRes.json()) as {
				data: Array<{ category: string; deepLinkPath: string }>;
			};
			const afterCount = afterBlockBody.data.filter(
				(row) =>
					row.category === 'new_message' && row.deepLinkPath === `/messages/${SAFE02_THREAD_ID}`
			).length;
			expect(afterCount).toBe(beforeCount);
		} finally {
			await unblockEveryoneOnProfile(providerPage).catch(() => undefined);
			await unblockEveryoneOnProfile(seekerPage).catch(() => undefined);
			await providerContext.close();
			await seekerContext.close();
		}
	});
});
