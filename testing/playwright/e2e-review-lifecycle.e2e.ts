import { expect, test, type BrowserContextOptions } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { assertPrimaryListingLive } from './live-backend-assert';
import { signInSeeker } from './seeker-session';
import {
	SEED_REV_ELIGIBLE_SEEKER_EMAIL,
	SEED_REV_ELIGIBLE_SEEKER_PASSWORD,
	SEED_REV_EXISTING_REVIEW_ID,
	SEED_REV_EXISTING_SEEKER_EMAIL,
	SEED_REV_EXISTING_SEEKER_PASSWORD,
	SEED_REV_INELIGIBLE_REASON,
	SEED_REV_INELIGIBLE_SEEKER_EMAIL,
	SEED_REV_INELIGIBLE_SEEKER_ID,
	SEED_REV_INELIGIBLE_SEEKER_PASSWORD,
	SEED_REV_PROVIDER_EMAIL,
	SEED_REV_PROVIDER_PASSWORD,
	SEED_REV_PROVIDER_PROFILE_ID
} from '../../scripts/seed-reviews-constants';

async function signInProvider(
	page: import('@playwright/test').Page,
	returnTo = '/provider/reviews'
) {
	await page.goto(`/sign-in?flow=sign-in&returnTo=${encodeURIComponent(returnTo)}`);
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Email').fill(SEED_REV_PROVIDER_EMAIL);
	await page.getByLabel('Password').fill(SEED_REV_PROVIDER_PASSWORD);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page).toHaveURL(new RegExp(returnTo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), {
		timeout: 15_000
	});
}

test.describe('US-REV-01 leave a review that counts', () => {
	test.describe.configure({ mode: 'serial' });
	let seekerStorageState: BrowserContextOptions['storageState'];

	test.beforeAll(async ({ browser, request }) => {
		const reseedRes = await request.post('/api/dev/reseed-reviews');
		expect(reseedRes.ok()).toBeTruthy();

		const ageRes = await request.post('/api/dev/review-thread-age', {
			data: {
				seekerId: SEED_REV_INELIGIBLE_SEEKER_ID,
				providerProfileId: SEED_REV_PROVIDER_PROFILE_ID,
				ageHours: 12
			}
		});
		expect(ageRes.ok()).toBeTruthy();

		const context = await browser.newContext();
		const page = await context.newPage();
		await signInSeeker(
			page,
			SEED_REV_INELIGIBLE_SEEKER_EMAIL,
			SEED_REV_INELIGIBLE_SEEKER_PASSWORD,
			`/provider/${SEED_REV_PROVIDER_PROFILE_ID}/review`
		);
		seekerStorageState = await context.storageState();
		await context.close();
	});

	test('TC-REV-01b: ineligible review page explains why instead of hiding', async ({ browser }) => {
		const context = await browser.newContext({ storageState: seekerStorageState });
		const page = await context.newPage();
		const reviewPath = `/provider/${SEED_REV_PROVIDER_PROFILE_ID}/review`;

		await page.goto(reviewPath);

		await expect(page.getByTestId('review-ineligible-reason')).toHaveText(
			SEED_REV_INELIGIBLE_REASON
		);
		await expect(page.getByTestId('review-compose-form')).toHaveCount(0);

		await assertPrimaryListingLive(page.request);
		const axe = await new AxeBuilder({ page }).include('[data-testid="review-panel"]').analyze();
		const serious = axe.violations.filter((v) => ['critical', 'serious'].includes(v.impact ?? ''));
		expect(serious).toEqual([]);

		// The profile explains the same reason in place instead of linking to a dead end (H-13).
		await page.goto(`/provider/${SEED_REV_PROVIDER_PROFILE_ID}`);
		await expect(page.getByTestId('profile-review-ineligible')).toHaveText(
			SEED_REV_INELIGIBLE_REASON
		);
		await expect(page.getByRole('link', { name: 'Write a review' })).toHaveCount(0);

		await context.close();
	});

	test('TC-REV-01a: thread ages past 24h and compose form appears', async ({
		browser,
		request
	}) => {
		const tickRes = await request.post('/api/dev/review-thread-age', {
			data: {
				seekerId: SEED_REV_INELIGIBLE_SEEKER_ID,
				providerProfileId: SEED_REV_PROVIDER_PROFILE_ID,
				ageHours: 48
			}
		});
		expect(tickRes.ok()).toBeTruthy();

		const context = await browser.newContext({ storageState: seekerStorageState });
		const page = await context.newPage();
		await page.goto(`/provider/${SEED_REV_PROVIDER_PROFILE_ID}/review`);
		await expect(page.getByTestId('review-compose-form')).toBeVisible();

		const eligibilityRes = await page.request.get(
			`/api/reviews/eligibility/${SEED_REV_PROVIDER_PROFILE_ID}`
		);
		expect(eligibilityRes.ok()).toBeTruthy();
		const eligibilityBody = (await eligibilityRes.json()) as { data: { eligible: boolean } };
		expect(eligibilityBody.data.eligible).toBe(true);

		await context.close();
	});

	test('TC-REV-01a/01c: eligible submit is live; duplicate rejected', async ({ browser }) => {
		const context = await browser.newContext({ storageState: seekerStorageState });
		const page = await context.newPage();

		const submitRes = await page.request.post('/api/reviews', {
			data: {
				providerProfileId: SEED_REV_PROVIDER_PROFILE_ID,
				rating: 5,
				body: 'Professional and attentive - would book again.'
			}
		});
		expect(submitRes.status(), await submitRes.text()).toBe(201);

		const profileRes = await page.request.get(
			`/api/reviews/provider/${SEED_REV_PROVIDER_PROFILE_ID}`
		);
		expect(profileRes.ok()).toBeTruthy();
		const profileBody = (await profileRes.json()) as { data: Array<{ body: string }> };
		expect(
			profileBody.data.some((review) => review.body.includes('Professional and attentive'))
		).toBe(true);

		await page.goto(`/provider/${SEED_REV_PROVIDER_PROFILE_ID}/review`);
		await expect(page.getByTestId('review-manage-copy')).toContainText(
			'Your review is live on this profile.'
		);
		await expect(page.getByTestId('review-compose-form')).toHaveCount(0);

		const eligibilityRes = await page.request.get(
			`/api/reviews/eligibility/${SEED_REV_PROVIDER_PROFILE_ID}`
		);
		expect(eligibilityRes.ok()).toBeTruthy();
		const eligibilityBody = (await eligibilityRes.json()) as {
			data: { eligible: boolean; reason?: string };
		};
		expect(eligibilityBody.data.eligible).toBe(false);
		expect(eligibilityBody.data.reason).toContain('already reviewed');

		const duplicateRes = await page.request.post('/api/reviews', {
			data: {
				providerProfileId: SEED_REV_PROVIDER_PROFILE_ID,
				rating: 4,
				body: 'Second try'
			}
		});
		expect(duplicateRes.status()).toBe(409);
		const duplicateBody = (await duplicateRes.json()) as { error: { code: string } };
		expect(duplicateBody.error.code).toBe('REVIEW_ALREADY_EXISTS');

		await context.close();
	});
});

test.describe('US-REV-02 live immediately, human-removable only', () => {
	test.beforeAll(async ({ browser, request }) => {
		const reseedRes = await request.post('/api/dev/reseed-reviews');
		expect(reseedRes.ok()).toBeTruthy();

		const ageRes = await request.post('/api/dev/review-thread-age', {
			data: {
				seekerId: SEED_REV_INELIGIBLE_SEEKER_ID,
				providerProfileId: SEED_REV_PROVIDER_PROFILE_ID,
				ageHours: 48
			}
		});
		expect(ageRes.ok()).toBeTruthy();

		const context = await browser.newContext();
		const page = await context.newPage();
		await signInSeeker(
			page,
			SEED_REV_INELIGIBLE_SEEKER_EMAIL,
			SEED_REV_INELIGIBLE_SEEKER_PASSWORD,
			`/provider/${SEED_REV_PROVIDER_PROFILE_ID}/review`
		);

		const submitRes = await page.request.post('/api/reviews', {
			data: {
				providerProfileId: SEED_REV_PROVIDER_PROFILE_ID,
				rating: 5,
				body: 'Professional and attentive - would book again.'
			}
		});
		expect(submitRes.status(), await submitRes.text()).toBe(201);
		await context.close();
	});

	test('TC-REV-02a: submitted review is live on profile with no pending state', async ({
		browser
	}) => {
		const context = await browser.newContext();
		const page = await context.newPage();

		await page.goto(`/provider/${SEED_REV_PROVIDER_PROFILE_ID}`);
		await expect(page.getByTestId('profile-reviews')).toBeVisible();
		await expect(
			page.getByTestId('profile-review-item').filter({
				hasText: 'Professional and attentive'
			})
		).toBeVisible();
		await expect(page.getByText(/pending|queued|under review/i)).toHaveCount(0);

		await context.close();
	});

	test('TC-REV-02b: rating aggregate reflects new review in the same profile read', async ({
		request
	}) => {
		const profileRes = await request.get(`/api/provider/profile/${SEED_REV_PROVIDER_PROFILE_ID}`);
		expect(profileRes.ok()).toBeTruthy();
		const profileBody = (await profileRes.json()) as {
			data: { rating: { average: number; count: number } | { state: 'new' } };
		};
		expect(profileBody.data.rating).toEqual({ average: 4.5, count: 2 });
	});

	test('TC-REV-02c: reporting a review does not remove it', async ({ browser, request }) => {
		const reviewsRes = await request.get(`/api/reviews/provider/${SEED_REV_PROVIDER_PROFILE_ID}`);
		expect(reviewsRes.ok()).toBeTruthy();
		const reviewsBody = (await reviewsRes.json()) as {
			data: Array<{ id: string; body: string }>;
		};
		const target = reviewsBody.data.find((review) =>
			review.body.includes('Professional and attentive')
		);
		expect(target).toBeDefined();

		const context = await browser.newContext();
		const page = await context.newPage();
		await signInSeeker(
			page,
			SEED_REV_ELIGIBLE_SEEKER_EMAIL,
			SEED_REV_ELIGIBLE_SEEKER_PASSWORD,
			`/provider/${SEED_REV_PROVIDER_PROFILE_ID}`
		);

		for (const reason of ['spam_scam', 'harassment'] as const) {
			const reportRes = await page.request.post('/api/trust/reports', {
				data: {
					targetType: 'review',
					targetId: target!.id,
					reason
				}
			});
			expect(reportRes.status(), await reportRes.text()).toBe(201);
		}

		const afterRes = await page.request.get(
			`/api/reviews/provider/${SEED_REV_PROVIDER_PROFILE_ID}`
		);
		expect(afterRes.ok()).toBeTruthy();
		const afterBody = (await afterRes.json()) as { data: Array<{ id: string }> };
		expect(afterBody.data.some((review) => review.id === target!.id)).toBe(true);

		await context.close();
	});
});

test.describe('US-REV-03 change my mind', () => {
	test.beforeAll(async ({ request }) => {
		const reseedRes = await request.post('/api/dev/reseed-reviews');
		expect(reseedRes.ok()).toBeTruthy();
	});

	test('TC-REV-03a: edit updates aggregate and shows edited marker', async ({ browser }) => {
		const context = await browser.newContext();
		const page = await context.newPage();
		const reviewPath = `/provider/${SEED_REV_PROVIDER_PROFILE_ID}/review`;

		await signInSeeker(
			page,
			SEED_REV_EXISTING_SEEKER_EMAIL,
			SEED_REV_EXISTING_SEEKER_PASSWORD,
			reviewPath
		);

		await expect(page.getByTestId('review-own-summary')).toBeVisible();
		await page.waitForFunction(() => {
			const panel = document.querySelector('[data-testid="review-panel"]');
			return panel?.getAttribute('data-review-hydrated') === 'true';
		});
		await page.getByRole('button', { name: 'Edit review' }).click();
		await expect(page.getByTestId('review-compose-form')).toBeVisible();

		const ratingInput = page.locator('input[name="rating"][value="5"]');
		await ratingInput.check();
		await page.locator('#reviewBody').fill('Updated after more thought.');
		await page.getByRole('button', { name: 'Update review' }).click();
		await page.getByRole('button', { name: 'Confirm update' }).click();

		await expect(page.getByTestId('review-own-edited')).toBeVisible();

		const profileRes = await page.request.get(
			`/api/reviews/provider/${SEED_REV_PROVIDER_PROFILE_ID}`
		);
		expect(profileRes.ok()).toBeTruthy();
		const profileBody = (await profileRes.json()) as {
			data: Array<{ id: string; body: string; isEdited: boolean }>;
		};
		const updated = profileBody.data.find((review) => review.id === SEED_REV_EXISTING_REVIEW_ID);
		expect(updated?.body).toBe('Updated after more thought.');
		expect(updated?.isEdited).toBe(true);

		const aggregateRes = await page.request.get(
			`/api/provider/profile/${SEED_REV_PROVIDER_PROFILE_ID}`
		);
		expect(aggregateRes.ok()).toBeTruthy();
		const aggregateBody = (await aggregateRes.json()) as {
			data: { rating: { average: number; count: number } | { state: 'new' } };
		};
		expect(aggregateBody.data.rating).toEqual({ average: 5, count: 1 });

		await page.goto(`/provider/${SEED_REV_PROVIDER_PROFILE_ID}`);
		await expect(page.getByTestId('profile-review-edited')).toBeVisible();

		await assertPrimaryListingLive(page.request);
		const axe = await new AxeBuilder({ page }).include('[data-testid="profile-reviews"]').analyze();
		const serious = axe.violations.filter((v) => ['critical', 'serious'].includes(v.impact ?? ''));
		expect(serious).toEqual([]);

		await context.close();
	});

	test('TC-REV-03c: manage view is server-rendered for existing reviewer', async ({ browser }) => {
		const context = await browser.newContext();
		const page = await context.newPage();
		const reviewPath = `/provider/${SEED_REV_PROVIDER_PROFILE_ID}/review`;

		await signInSeeker(
			page,
			SEED_REV_EXISTING_SEEKER_EMAIL,
			SEED_REV_EXISTING_SEEKER_PASSWORD,
			reviewPath
		);

		const response = await page.request.get(reviewPath);
		expect(response.ok()).toBeTruthy();
		const html = await response.text();
		expect(html).toContain('data-testid="review-own-summary"');
		expect(html).toContain('Your review');
		expect(html).not.toContain('data-testid="review-compose-form"');

		await context.close();
	});

	test('TC-REV-03b: delete removes review after confirmation', async ({ browser, request }) => {
		const reseedRes = await request.post('/api/dev/reseed-reviews');
		expect(reseedRes.ok()).toBeTruthy();

		const context = await browser.newContext();
		const page = await context.newPage();
		const reviewPath = `/provider/${SEED_REV_PROVIDER_PROFILE_ID}/review`;

		await signInSeeker(
			page,
			SEED_REV_EXISTING_SEEKER_EMAIL,
			SEED_REV_EXISTING_SEEKER_PASSWORD,
			reviewPath
		);

		await page.waitForFunction(() => {
			const panel = document.querySelector('[data-testid="review-panel"]');
			return panel?.getAttribute('data-review-hydrated') === 'true';
		});
		await page.getByTestId('review-delete-button').click();
		await expect(page.getByTestId('review-delete-confirm')).toBeVisible();
		await page.getByRole('button', { name: 'Confirm delete' }).click();
		await expect(page.getByTestId('review-deleted')).toBeVisible();

		const listedRes = await page.request.get(
			`/api/reviews/provider/${SEED_REV_PROVIDER_PROFILE_ID}`
		);
		expect(listedRes.ok()).toBeTruthy();
		const listedBody = (await listedRes.json()) as { data: Array<{ id: string }> };
		expect(listedBody.data.some((review) => review.id === SEED_REV_EXISTING_REVIEW_ID)).toBe(false);

		const aggregateRes = await page.request.get(
			`/api/provider/profile/${SEED_REV_PROVIDER_PROFILE_ID}`
		);
		expect(aggregateRes.ok()).toBeTruthy();
		const aggregateBody = (await aggregateRes.json()) as {
			data: { rating: { state: 'new' } | { average: number; count: number } };
		};
		expect(aggregateBody.data.rating).toEqual({ state: 'new' });

		await context.close();
	});
});

test.describe('US-REV-05 provider right of reply', () => {
	test.beforeAll(async ({ request }) => {
		const reseedRes = await request.post('/api/dev/reseed-reviews');
		expect(reseedRes.ok()).toBeTruthy();
	});

	test('TC-REV-05a: provider posts one reply and duplicate is rejected', async ({ browser }) => {
		const context = await browser.newContext();
		const page = await context.newPage();
		await signInProvider(page, '/provider/reviews');

		const reviewItem = page
			.getByTestId('provider-review-item')
			.filter({ hasText: 'Already reviewed this provider.' });
		await expect(reviewItem).toBeVisible();
		await reviewItem.locator('summary').click();
		await expect(reviewItem.getByTestId('provider-reply-compose')).toBeVisible();

		const replyRes = await page.request.post(`/api/reviews/${SEED_REV_EXISTING_REVIEW_ID}/reply`, {
			data: { body: 'Thanks for visiting — glad the session helped.' }
		});
		expect(replyRes.status(), await replyRes.text()).toBe(200);

		await page.reload();
		await expect(reviewItem.getByTestId('provider-review-reply')).toContainText(
			'Thanks for visiting — glad the session helped.'
		);
		await expect(reviewItem.getByTestId('provider-reply-compose')).toHaveCount(0);

		await page.goto(`/provider/${SEED_REV_PROVIDER_PROFILE_ID}`);
		await expect(page.getByTestId('profile-review-reply')).toContainText(
			'Thanks for visiting — glad the session helped.'
		);

		const duplicateRes = await page.request.post(
			`/api/reviews/${SEED_REV_EXISTING_REVIEW_ID}/reply`,
			{ data: { body: 'Second reply attempt.' } }
		);
		expect(duplicateRes.status()).toBe(409);
		const duplicateBody = (await duplicateRes.json()) as { error: { code: string } };
		expect(duplicateBody.error.code).toBe('REPLY_ALREADY_EXISTS');

		await assertPrimaryListingLive(page.request);
		const axe = await new AxeBuilder({ page }).include('[data-testid="profile-reviews"]').analyze();
		const serious = axe.violations.filter((v) => ['critical', 'serious'].includes(v.impact ?? ''));
		expect(serious).toEqual([]);

		await context.close();
	});

	test('TC-REV-05b: reporting a reply uses the same review report path', async ({
		browser,
		request
	}) => {
		const reseedRes = await request.post('/api/dev/reseed-reviews');
		expect(reseedRes.ok()).toBeTruthy();

		const providerContext = await browser.newContext();
		const providerPage = await providerContext.newPage();
		await signInProvider(providerPage, '/provider/reviews');

		const replyRes = await providerPage.request.post(
			`/api/reviews/${SEED_REV_EXISTING_REVIEW_ID}/reply`,
			{ data: { body: 'Provider reply for moderation test.' } }
		);
		expect(replyRes.ok()).toBeTruthy();
		await providerContext.close();

		const seekerContext = await browser.newContext();
		const seekerPage = await seekerContext.newPage();
		await signInSeeker(
			seekerPage,
			SEED_REV_ELIGIBLE_SEEKER_EMAIL,
			SEED_REV_ELIGIBLE_SEEKER_PASSWORD,
			`/provider/${SEED_REV_PROVIDER_PROFILE_ID}`
		);

		const reportRes = await seekerPage.request.post('/api/trust/reports', {
			data: {
				targetType: 'review',
				targetId: SEED_REV_EXISTING_REVIEW_ID,
				reason: 'harassment'
			}
		});
		expect(reportRes.status(), await reportRes.text()).toBe(201);

		const profileRes = await seekerPage.request.get(
			`/api/reviews/provider/${SEED_REV_PROVIDER_PROFILE_ID}`
		);
		expect(profileRes.ok()).toBeTruthy();
		const profileBody = (await profileRes.json()) as {
			data: Array<{ id: string; providerReply: { body: string } | null }>;
		};
		const target = profileBody.data.find((review) => review.id === SEED_REV_EXISTING_REVIEW_ID);
		expect(target?.providerReply?.body).toBe('Provider reply for moderation test.');

		await seekerContext.close();
	});
});
