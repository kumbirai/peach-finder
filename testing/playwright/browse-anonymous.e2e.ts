import { expect, test } from './e2e-fixtures';
import { expectDiscoveryResultsSummary } from './discovery-results-summary';
import AxeBuilder from '@axe-core/playwright';
import { SEED_CORE_PRIMARY_PROFILE_ID } from '../../scripts/seed-core';
import { assertPrimaryListingLive } from './live-backend-assert';
import { attemptSendFromProfileComposer } from './messaging-ui';
import { unblockEveryoneOnProfile } from './trust-ui';

test.describe('US-ACC-01 anonymous browse', () => {
	test('TC-PF-03: guest primary nav lists practice signup', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto('/');
		const listPractice = page.getByRole('navigation', { name: 'Primary' }).getByRole('link', {
			name: /List your practice|For therapists/i
		});
		await expect(listPractice.first()).toBeVisible();
		await listPractice.first().click();
		await expect(page).toHaveURL(/\/provider\/register/);
	});

	test('TC-ACC-01a: homepage search filter and profile without login wall', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByRole('heading', { level: 1 })).toContainText(
			'Find a massage therapist, right now.'
		);
		await expectDiscoveryResultsSummary(page);

		await page.getByLabel('Search therapists').fill('zulu');
		await page.getByRole('button', { name: 'Search' }).click();
		await expect(page).toHaveURL(/lang=zu/);

		await page.goto('/?lang=zu&verified=1');
		await expect(page).toHaveURL(/verified=1/);
		await expectDiscoveryResultsSummary(page);

		const firstProfileLink = page.locator('a.profile-link[href^="/provider/"]').first();
		await expect(firstProfileLink).toBeVisible({ timeout: 15_000 });
		await Promise.all([
			page.waitForURL(/\/provider\//, { timeout: 15_000 }),
			firstProfileLink.click()
		]);
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'About', exact: true })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Services', exact: true })).toBeVisible();
	});

	test('TC-ACC-01b: gated actions visible and route to sign-in', async ({ page }) => {
		await page.goto(`/provider/${SEED_CORE_PRIMARY_PROFILE_ID}`);
		const contactBar = page.getByRole('group', { name: 'Contact actions' });
		const profileActions = page.getByRole('group', { name: 'Profile actions' });
		const message = contactBar.getByRole('link', { name: /^Message / });
		const review = page.getByRole('link', { name: 'Write a review' });
		const report = profileActions.getByRole('link', { name: 'Report' });
		const block = profileActions.getByRole('link', { name: 'Block' });
		await expect(message).toBeVisible();
		await expect(review).toBeVisible();
		await profileActions.getByText('Safety actions', { exact: true }).click();
		await expect(report).toBeVisible();
		await expect(block).toBeVisible();

		await message.click();
		await expect(page).toHaveURL(/\/sign-in\?/);
		await expect(page.getByRole('heading', { level: 1 })).toContainText(
			/sign in|create your account/i
		);

		await page.goto(`/provider/${SEED_CORE_PRIMARY_PROFILE_ID}`);
		await profileActions.getByText('Safety actions', { exact: true }).click();
		await block.click();
		await expect(page).toHaveURL(/action=block/);
	});

	test('search filters and the sign-up return path work with JavaScript disabled', async ({
		browser,
		baseURL
	}) => {
		const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
		try {
			const page = await context.newPage();
			await page.goto('/?verified=1');
			await page.getByRole('combobox', { name: 'Search therapists' }).fill('zzzloremzz');
			await page.getByRole('button', { name: 'Search' }).click();
			await expect(page).toHaveURL(
				(url) =>
					url.searchParams.get('verified') === '1' && url.searchParams.get('q') === 'zzzloremzz'
			);
			await expect(page.getByRole('link', { name: 'Clear search' })).toBeVisible();

			await page.goto(`/provider/${SEED_CORE_PRIMARY_PROFILE_ID}`);
			await page
				.getByTestId('profile-inline-cta')
				.getByRole('link', { name: /^Message / })
				.click();
			// First-time visitors land on sign-up, with a switch for those who have an account (H-09).
			await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
			await expect(
				page.getByRole('main').getByRole('link', { name: 'Sign in', exact: true })
			).toBeVisible();
			const url = new URL(page.url());
			expect(url.searchParams.get('action')).toBe('message');
			expect(url.searchParams.get('providerProfileId')).toBe(SEED_CORE_PRIMARY_PROFILE_ID);
		} finally {
			await context.close();
		}
	});

	test('a profile block resumes after sign-up and takes effect only after confirmation', async ({
		page
	}) => {
		const ownerId = '01900000-0000-7000-8000-000000000001';
		const profilePath = `/provider/${SEED_CORE_PRIMARY_PROFILE_ID}`;
		const email = `profile-block-${Date.now()}@example.com`;
		await page.goto(profilePath);
		await page.getByText('Safety actions', { exact: true }).click();
		await page.getByRole('link', { name: 'Block', exact: true }).click();
		await page.locator('form[data-form-ready="true"]').waitFor();
		await page.getByLabel('Your name').fill('Blocking test seeker');
		await page.getByLabel('Email').fill(email);
		await page.getByLabel('Password').fill('password123');
		await page.locator('input[name="acceptedTerms"]').check();
		await page.getByRole('button', { name: 'Create account' }).click();
		await expect(page).toHaveURL((url) => url.pathname === `${profilePath}/block`, {
			timeout: 15_000
		});

		const verification = await page.request.post('/api/dev/verify-email', { data: { email } });
		expect(verification.ok(), await verification.text()).toBe(true);
		const before = await page.request.get('/api/trust/blocks');
		expect(await before.json()).toMatchObject({ data: [] });

		await page.getByRole('button', { name: 'Confirm block' }).click();
		await expect(page.getByRole('status')).toContainText('is blocked');
		try {
			const after = await page.request.get('/api/trust/blocks');
			expect(await after.json()).toMatchObject({ data: [{ blockedId: ownerId }] });
			await page.goto(`/messages/compose/${SEED_CORE_PRIMARY_PROFILE_ID}`);
			expect(
				await attemptSendFromProfileComposer(
					page,
					SEED_CORE_PRIMARY_PROFILE_ID,
					'I cannot send this.'
				)
			).toBe(404);
		} finally {
			await unblockEveryoneOnProfile(page);
		}
		await page.goto(`/messages/compose/${SEED_CORE_PRIMARY_PROFILE_ID}`);
		await expect(page.getByLabel('Your message')).toBeVisible();
	});

	test('mobile homepage has no critical or serious axe violations', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 844 });
		await page.goto('/');
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
