import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { SEED_CORE_PRIMARY_PROFILE_ID } from '../../scripts/seed-core';
import { assertPrimaryListingLive } from './live-backend-assert';
import { BADGE_EXPLANATIONS, SAFETY_PAGE_PATH } from '../../src/lib/trust-badges';
import { waitForAppReady } from './app-ready';

const NOMSA_PROFILE_ID = '01900000-0000-7000-8000-000000000104';

test.describe('US-VIEW-04 badges that explain themselves', () => {
	test('TC-VIEW-04a: only Identity verified and Active this week trust badges render', async ({
		page
	}) => {
		await page.goto(`/provider/${SEED_CORE_PRIMARY_PROFILE_ID}`);
		const activity = page
			.getByTestId('profile-view')
			.getByText(/^(Online now|Active today|Active this week|Active a while ago)$/);
		const available = await page.getByTestId('profile-view').getByText('Available now').count();
		await expect(activity).toHaveCount(available > 0 ? 0 : 1);

		await page.goto(`/provider/${NOMSA_PROFILE_ID}`);
		const badges = page.getByTestId('profile-trust-badges');
		await expect(badges.getByTestId('trust-badge-verified')).toBeVisible();
		await expect(badges.getByTestId('trust-badge-active-week')).toBeVisible();
		await expect(badges.locator('[data-kind="verified"]')).toHaveCount(1);
		await expect(badges.locator('[data-kind="active-week"]')).toHaveCount(1);

		await page.goto('/');
		const cardBadges = page.locator('.trust-row [data-component="badge"][data-kind]');
		const kinds = await cardBadges.evaluateAll((nodes) =>
			nodes.map((node) => node.getAttribute('data-kind'))
		);
		for (const kind of kinds) {
			expect(['verified', 'active-week']).toContain(kind);
		}
	});

	test('TC-VIEW-04b: tap reveals explanation and badge links to safety page', async ({ page }) => {
		await page.goto(`/provider/${NOMSA_PROFILE_ID}`);
		await expect(page.getByTestId('profile-view')).toBeVisible({ timeout: 15_000 });
		await waitForAppReady(page);
		const verified = page.getByTestId('profile-trust-badges').getByTestId('trust-badge-verified');
		await expect(verified).toHaveRole('button');

		await verified.focus();
		await verified.press('Enter');
		await expect(verified.locator('..').locator('.explanation')).toBeVisible();
		await expect(verified.locator('..').locator('.explanation')).toContainText(
			BADGE_EXPLANATIONS.verified
		);
		await verified.press('Tab');
		const learnMore = verified.locator('..').getByRole('link', { name: 'Learn more' });
		await expect(learnMore).toBeFocused();
		await learnMore.press('Escape');
		await expect(verified).toBeFocused();
		await expect(verified).toHaveAttribute('aria-expanded', 'false');

		const activeWeek = page.getByTestId('trust-badge-active-week');
		await activeWeek.click();
		await expect(activeWeek.locator('..').locator('.explanation')).toBeVisible();
		await expect(activeWeek.locator('..').locator('.explanation')).toContainText(
			BADGE_EXPLANATIONS['active-week']
		);

		await verified.click();
		await expect(verified).toHaveAttribute('data-expanded', 'true', { timeout: 15_000 });
		await expect(verified.locator('..').locator('a.learn-more')).toHaveAttribute(
			'href',
			SAFETY_PAGE_PATH
		);
		await verified.locator('..').locator('a.learn-more').click();
		await page.waitForURL(`**${SAFETY_PAGE_PATH}`);
		await expect(page.getByTestId('safety-page')).toBeVisible();
		await expect(page.getByTestId('safety-badge-meanings')).toContainText('Identity verified');
		await expect(page.getByTestId('safety-badge-meanings')).toContainText('Active this week');
	});

	test('GET /api/trust/safety-info returns configured HTML', async ({ request }) => {
		const res = await request.get('/api/trust/safety-info');
		expect(res.ok()).toBeTruthy();
		const body = (await res.json()) as { data: { html: string } };
		expect(body.data.html).toContain('Meet in a public');
	});

	test('safety page has no critical or serious axe violations', async ({ page }) => {
		await page.goto(SAFETY_PAGE_PATH);
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
