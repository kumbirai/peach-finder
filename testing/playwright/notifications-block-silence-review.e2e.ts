import { expect, test } from './e2e-fixtures';
import { assertPrimaryListingLive } from './live-backend-assert';
import { dispatchNotifications } from './notifications-dev';
import { publishReviewViaUi } from './reviews-ui';
import { blockViaThreadSafetyPanel, unblockEveryoneOnProfile } from './trust-ui';
import { completeSignInIfNeeded } from './sign-in-flow';

import {
	SEED_REV_ELIGIBLE_SEEKER_EMAIL,
	SEED_REV_ELIGIBLE_SEEKER_PASSWORD,
	SEED_REV_ELIGIBLE_THREAD_ID,
	SEED_REV_PROVIDER_EMAIL,
	SEED_REV_PROVIDER_PASSWORD,
	SEED_REV_PROVIDER_PROFILE_ID
} from '../../scripts/seed-reviews-constants';

test.describe('block-silence for actor-attributed reviews', () => {
	test('blocked reviewer does not create review_received after dispatch', async ({
		browser,
		request
	}) => {
		const reseed = await request.post('/api/dev/reseed-reviews');
		expect(reseed.ok()).toBeTruthy();
		await assertPrimaryListingLive(request);

		const seekerCtx = await browser.newContext();
		const seekerPage = await seekerCtx.newPage();
		await completeSignInIfNeeded(
			seekerPage,
			SEED_REV_ELIGIBLE_SEEKER_EMAIL,
			SEED_REV_ELIGIBLE_SEEKER_PASSWORD,
			`/provider/${SEED_REV_PROVIDER_PROFILE_ID}/review`
		);
		await expect(seekerPage.getByTestId('review-compose-form')).toBeVisible();
		await publishReviewViaUi(seekerPage, {
			rating: 5,
			body: 'Block-silence review body that must not notify.'
		});
		const threadId = SEED_REV_ELIGIBLE_THREAD_ID;
		const threadCheck = await seekerPage.request.get(`/api/messaging/threads/${threadId}/messages`);
		expect(threadCheck.ok(), await threadCheck.text()).toBeTruthy();
		await seekerCtx.close();

		const providerCtx = await browser.newContext();
		const providerPage = await providerCtx.newPage();
		await completeSignInIfNeeded(
			providerPage,
			SEED_REV_PROVIDER_EMAIL,
			SEED_REV_PROVIDER_PASSWORD,
			`/messages/${threadId}`
		);
		await providerPage.locator('[data-thread-ready="true"]').waitFor();
		await blockViaThreadSafetyPanel(providerPage);

		try {
			const beforeInbox = await providerPage.request.get('/api/notifications/in-app?limit=50');
			expect(beforeInbox.ok()).toBeTruthy();
			const before = (await beforeInbox.json()) as {
				data: Array<{ id: string; category: string }>;
			};
			const beforeIds = new Set(before.data.map((row) => row.id));

			await dispatchNotifications(providerPage.request);
			const inbox = await providerPage.request.get('/api/notifications/in-app?limit=50');
			expect(inbox.ok()).toBeTruthy();
			const body = (await inbox.json()) as {
				data: Array<{ id: string; category: string }>;
			};
			const addedReviews = body.data.filter(
				(row) => row.category === 'review_received' && !beforeIds.has(row.id)
			);
			expect(addedReviews).toEqual([]);
		} finally {
			await unblockEveryoneOnProfile(providerPage);
			await providerCtx.close();
		}
	});
});
