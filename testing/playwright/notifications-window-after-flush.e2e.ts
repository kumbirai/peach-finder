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
import { openThreadWithProvider, sendMessageInThread } from './messaging-ui';
import { dispatchNotifications, flushNotificationBatches } from './notifications-dev';
import { ensurePairUnblockedViaProfile } from './trust-ui';

const DUAL_ROLE_DISPLAY_NAME = 'Jordan B.';

test.describe('LLD §2.11 window after flush', () => {
	test('a message after flush opens a second notification window', async ({ browser }) => {
		test.setTimeout(180_000);
		await restorePrimaryListing(browser);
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

		const threadId = await openThreadWithProvider(
			seekerPage,
			SEED_CORE_PRIMARY_PROFILE_ID,
			'Window one'
		);

		await dispatchNotifications(seekerPage.request);
		await flushNotificationBatches(providerPage.request);

		const afterFirst = await providerPage.request.get('/api/notifications/in-app?limit=50');
		const firstBody = (await afterFirst.json()) as {
			data: Array<{ category: string; title: string; deepLinkPath: string }>;
		};
		const firstWindow = firstBody.data.filter(
			(row) => row.category === 'new_message' && row.deepLinkPath === `/messages/${threadId}`
		);
		expect(firstWindow.length).toBeGreaterThanOrEqual(1);

		await seekerPage.goto(`/messages/${threadId}`);
		await seekerPage.locator('[data-thread-ready="true"]').waitFor();
		await sendMessageInThread(seekerPage, 'Window two after flush');
		await dispatchNotifications(seekerPage.request);

		const afterSecond = await providerPage.request.get('/api/notifications/in-app?limit=50');
		const secondBody = (await afterSecond.json()) as {
			data: Array<{ category: string; title: string; deepLinkPath: string }>;
		};
		const windows = secondBody.data.filter(
			(row) => row.category === 'new_message' && row.deepLinkPath === `/messages/${threadId}`
		);
		expect(windows.length).toBeGreaterThanOrEqual(2);
		expect(windows.some((row) => /Window one|new message from/i.test(row.title))).toBe(true);
		expect(
			windows.some((row) =>
				new RegExp(`new message from ${DUAL_ROLE_DISPLAY_NAME}`, 'i').test(row.title)
			)
		).toBe(true);

		await seekerContext.close();
		await providerContext.close();
	});
});
