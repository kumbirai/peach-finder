import type { BrowserContextOptions } from '@playwright/test';
import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import {
	SEED_CORE_PRIMARY_PROFILE_ID,
	SEED_DUAL_ROLE_EMAIL,
	SEED_DUAL_ROLE_PASSWORD,
	SEED_DUAL_ROLE_PROFILE_ID
} from '../../scripts/seed-core';
import {
	assertPrimaryListingLive,
	assertSearchContainsProfile,
	assertSearchDoesNotContainProfile
} from './live-backend-assert';
import { restorePrimaryListing } from './restore-primary-listing';
import { attemptPostMessageInThread, sendMessageInThread } from './messaging-ui';
import { confirmBlockOnProviderBlockPage, unblockEveryoneOnProfile } from './trust-ui';
import {
	SEED_SAFE02_AMARA_EMAIL,
	SEED_SAFE02_AMARA_PASSWORD,
	SEED_SAFE02_REVIEW_BODY,
	SEED_SAFE02_REVIEW_ID,
	SEED_SAFE02_SEEKER_EMAIL,
	SEED_SAFE02_SEEKER_PASSWORD
} from '../../scripts/seed-blocking-constants';

const AMARA_OWNER_ID = '01900000-0000-7000-8000-000000000001';
const DUAL_AMARA_THREAD_ID = '01900000-0000-7000-8000-000000000881';

function isProfilePage(url: URL): boolean {
	return url.pathname === '/profile';
}

async function expectProfilePage(
	page: import('@playwright/test').Page,
	timeout = 15_000
): Promise<void> {
	await expect(page).toHaveURL(isProfilePage, { timeout });
}

async function signIn(
	page: import('@playwright/test').Page,
	email: string,
	password: string,
	returnTo = '/profile'
): Promise<void> {
	await page.goto(`/sign-in?flow=sign-in&returnTo=${encodeURIComponent(returnTo)}`);
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expectProfilePage(page);
}

test.describe.configure({ mode: 'serial' });

test.describe('US-SAFE-02 block instant silent messages both ways', () => {
	let dualRoleStorage: BrowserContextOptions['storageState'];
	let amaraStorage: BrowserContextOptions['storageState'];

	test.beforeAll(async ({ browser }) => {
		await restorePrimaryListing(browser);
		const dualContext = await browser.newContext();
		const dualPage = await dualContext.newPage();
		await signIn(dualPage, SEED_DUAL_ROLE_EMAIL, SEED_DUAL_ROLE_PASSWORD);
		await unblockEveryoneOnProfile(dualPage);
		dualRoleStorage = await dualContext.storageState();
		await dualContext.close();

		const amaraContext = await browser.newContext();
		const amaraPage = await amaraContext.newPage();
		await signIn(amaraPage, SEED_SAFE02_AMARA_EMAIL, SEED_SAFE02_AMARA_PASSWORD);
		amaraStorage = await amaraContext.storageState();
		await amaraContext.close();
	});

	test.afterAll(async ({ browser }) => {
		if (!dualRoleStorage) return;
		const cleanup = await browser.newContext({ storageState: dualRoleStorage });
		const page = await cleanup.newPage();
		await unblockEveryoneOnProfile(page);
		await cleanup.close();
	});

	test('TC-SAFE-02a: block stops messaging both ways immediately', async ({ browser }) => {
		test.setTimeout(60_000);
		const context = await browser.newContext({ storageState: dualRoleStorage });
		const page = await context.newPage();

		await page.goto(`/messages/${DUAL_AMARA_THREAD_ID}`);
		await page.locator('[data-thread-ready="true"]').waitFor();

		await confirmBlockOnProviderBlockPage(page, SEED_CORE_PRIMARY_PROFILE_ID);

		const threadResponse = await page.goto(`/messages/${DUAL_AMARA_THREAD_ID}`);
		expect(threadResponse?.status(), 'blocked pairs do not load thread pages').toBe(404);

		expect(
			await attemptPostMessageInThread(
				page.request,
				DUAL_AMARA_THREAD_ID,
				'Seeker attempt after block'
			)
		).toBe(404);
		expect(
			await attemptPostMessageInThread(
				page.request,
				DUAL_AMARA_THREAD_ID,
				'Second seeker attempt after block'
			)
		).toBe(404);

		const amaraContext = await browser.newContext({ storageState: amaraStorage });
		const amaraPage = await amaraContext.newPage();
		expect(
			await attemptPostMessageInThread(
				amaraPage.request,
				DUAL_AMARA_THREAD_ID,
				'Provider attempt after block'
			)
		).toBe(404);

		await amaraContext.close();
		await context.close();
	});

	test('TC-SAFE-02b: asymmetric discovery hide — blocker hidden from blocked party only', async ({
		browser
	}) => {
		const dualContext = await browser.newContext({ storageState: dualRoleStorage });
		const dualPage = await dualContext.newPage();
		await assertSearchContainsProfile(
			dualPage.request,
			SEED_CORE_PRIMARY_PROFILE_ID,
			'?q=deep+tissue'
		);

		const amaraContext = await browser.newContext({ storageState: amaraStorage });
		const amaraPage = await amaraContext.newPage();
		await assertSearchDoesNotContainProfile(
			amaraPage.request,
			SEED_DUAL_ROLE_PROFILE_ID,
			'?q=Jordan'
		);

		await amaraContext.close();
		await dualContext.close();
	});

	test('TC-SAFE-02c: blocked party receives no block notification', async ({ browser }) => {
		const amaraContext = await browser.newContext({ storageState: amaraStorage });
		const amaraPage = await amaraContext.newPage();

		const notifRes = await amaraPage.request.get('/api/notifications/in-app');
		expect(notifRes.ok()).toBeTruthy();
		const notifBody = (await notifRes.json()) as {
			data: Array<{ category: string; title: string }>;
		};
		expect(
			notifBody.data.some((entry) => entry.category.includes('block') || /block/i.test(entry.title))
		).toBe(false);

		await amaraContext.close();
	});

	test('TC-SAFE-02d: unblock via profile settings restores messaging', async ({ browser }) => {
		test.setTimeout(90_000);
		const context = await browser.newContext({ storageState: dualRoleStorage });
		const page = await context.newPage();

		const listRes = await page.request.get('/api/trust/blocks');
		expect(listRes.ok()).toBeTruthy();
		const listBody = (await listRes.json()) as {
			data: Array<{ blockedId: string; displayName: string }>;
		};
		expect(listBody.data.some((entry) => entry.blockedId === AMARA_OWNER_ID)).toBeTruthy();

		await page.goto('/profile');
		await expect(page.getByRole('heading', { name: 'Blocked people' })).toBeVisible();
		await expect(page.getByTestId('blocked-people-list')).toBeVisible();
		await assertPrimaryListingLive(page.request);
		const axeResults = await new AxeBuilder({ page })
			.include('[data-testid="blocked-people-list"]')
			.analyze();
		expect(
			axeResults.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
		).toEqual([]);
		await expect(page.getByText('Amara T.')).toBeVisible();
		await page
			.getByTestId(`unblock-${AMARA_OWNER_ID}`)
			.getByRole('button', { name: 'Unblock' })
			.click();
		await expect(page.getByTestId('blocked-people-empty')).toBeVisible({ timeout: 15_000 });

		await page.goto(`/messages/${DUAL_AMARA_THREAD_ID}`);
		await page.locator('[data-thread-ready="true"]').waitFor();
		await sendMessageInThread(page, 'Messaging restored after unblock');

		const amaraContext = await browser.newContext({ storageState: amaraStorage });
		const amaraPage = await amaraContext.newPage();
		await assertSearchContainsProfile(amaraPage.request, SEED_DUAL_ROLE_PROFILE_ID, '?q=Jordan');

		await amaraContext.close();
		await context.close();
	});
});

test.describe('US-REV-06 blocking does not rewrite history', () => {
	const SAFE02_THREAD_ID = '01900000-0000-7000-8000-00000000c311';

	test('TC-REV-06a: existing reviews survive a block in both directions', async ({
		browser,
		request
	}) => {
		const reseed = await request.post('/api/dev/reseed-blocking');
		expect(reseed.ok(), await reseed.text()).toBeTruthy();

		const context = await browser.newContext();
		const page = await context.newPage();
		const profilePath = `/provider/${SEED_CORE_PRIMARY_PROFILE_ID}`;
		await page.goto(`/sign-in?flow=sign-in&returnTo=${encodeURIComponent(profilePath)}`);
		await page.locator('form[data-form-ready="true"]').waitFor();
		await page.getByLabel('Email').fill(SEED_SAFE02_SEEKER_EMAIL);
		await page.getByLabel('Password').fill(SEED_SAFE02_SEEKER_PASSWORD);
		await page.getByRole('button', { name: 'Sign in' }).click();
		await expect(page).toHaveURL(new RegExp(profilePath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), {
			timeout: 15_000
		});

		await expect(page.getByTestId('profile-reviews')).toBeVisible();
		await expect(
			page.getByTestId('profile-review-item').filter({ hasText: SEED_SAFE02_REVIEW_BODY })
		).toBeVisible();

		const beforeRes = await page.request.get(
			`/api/reviews/provider/${SEED_CORE_PRIMARY_PROFILE_ID}`
		);
		expect(beforeRes.ok()).toBeTruthy();
		const beforeBody = (await beforeRes.json()) as { data: Array<{ id: string; body: string }> };
		const beforeReview = beforeBody.data.find((review) => review.id === SEED_SAFE02_REVIEW_ID);
		expect(beforeReview?.body).toBe(SEED_SAFE02_REVIEW_BODY);

		await confirmBlockOnProviderBlockPage(page, SEED_CORE_PRIMARY_PROFILE_ID);
		expect(
			await attemptPostMessageInThread(page.request, SAFE02_THREAD_ID, 'Blocked seeker attempt')
		).toBe(404);

		const afterRes = await page.request.get(
			`/api/reviews/provider/${SEED_CORE_PRIMARY_PROFILE_ID}`
		);
		expect(afterRes.ok()).toBeTruthy();
		const afterBody = (await afterRes.json()) as { data: Array<{ id: string; body: string }> };
		const afterReview = afterBody.data.find((review) => review.id === SEED_SAFE02_REVIEW_ID);
		expect(afterReview?.body).toBe(SEED_SAFE02_REVIEW_BODY);

		await page.goto(profilePath);
		await expect(
			page.getByTestId('profile-review-item').filter({ hasText: SEED_SAFE02_REVIEW_BODY })
		).toBeVisible();

		const amaraContext = await browser.newContext();
		const amaraPage = await amaraContext.newPage();
		await amaraPage.goto('/sign-in?flow=sign-in&returnTo=%2Fprovider%2Freviews');
		await amaraPage.locator('form[data-form-ready="true"]').waitFor();
		await amaraPage.getByLabel('Email').fill(SEED_SAFE02_AMARA_EMAIL);
		await amaraPage.getByLabel('Password').fill(SEED_SAFE02_AMARA_PASSWORD);
		await amaraPage.getByRole('button', { name: 'Sign in' }).click();
		await expect(amaraPage).toHaveURL(/\/provider\/reviews/, { timeout: 15_000 });
		await expect(
			amaraPage.getByTestId('provider-review-item').filter({ hasText: SEED_SAFE02_REVIEW_BODY })
		).toBeVisible();

		await assertPrimaryListingLive(page.request);
		const axe = await new AxeBuilder({ page }).include('[data-testid="profile-reviews"]').analyze();
		expect(axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual(
			[]
		);

		await amaraContext.close();
		await unblockEveryoneOnProfile(page);
		await context.close();
	});
});
