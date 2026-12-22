import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { assertPrimaryListingLive } from './live-backend-assert';
import { expectDiscoveryResultsSummary } from './discovery-results-summary';
import { registerAndPublishProvider } from './provider-session';
import { setAvailabilityViaToggle } from './availability-ui';
import { showMoreUntil } from './show-more-until';
import { waitForAppReady } from './app-ready';
import type { SearchCard } from '../../src/lib/types/discovery';

async function registerDiscProvider(
	page: import('@playwright/test').Page,
	request: import('@playwright/test').APIRequestContext
) {
	const stamp = Date.now();
	await registerAndPublishProvider(page, request, {
		name: 'Disc01 E2E',
		email: `e2e-disc01-${stamp}@example.com`,
		phone: `083${String(stamp).slice(-7)}`,
		password: 'password123'
	});
	const meRes = await page.request.get('/api/provider/me/profile');
	expect(meRes.ok()).toBeTruthy();
	const meBody = (await meRes.json()) as { data: { profileId: string } };
	return { profileId: meBody.data.profileId, displayName: 'Disc01 E2E' };
}

test.describe('US-DISC-01 homepage available now', () => {
	test('TC-DISC-01a: available cohort ordered by recency appears first', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByRole('heading', { level: 2, name: /\d+ available now/i })).toBeVisible();

		const catalogRes = await page.request.get('/api/discovery/search?limit=50');
		expect(catalogRes.ok()).toBe(true);
		const catalogBody = (await catalogRes.json()) as { meta: { availableTotalCount?: number } };
		const availableTotal = catalogBody.meta.availableTotalCount;
		expect(availableTotal).toBeGreaterThan(1);

		const response = await page.request.get('/api/discovery/search?available=1&limit=50');
		expect(response.ok()).toBe(true);
		const { data: available } = (await response.json()) as { data: SearchCard[] };
		expect(available.length).toBeGreaterThan(1);
		const timestamps = available.map((card) => {
			expect(card.availability.state).toBe('available');
			expect(card.availability.setAt).toBeTruthy();
			return Date.parse(card.availability.setAt!);
		});
		expect(timestamps).toEqual([...timestamps].sort((left, right) => right - left));
		await expect(
			page.getByRole('heading', { name: `${availableTotal} available now` })
		).toBeVisible();
		await waitForAppReady(page);
		const cards = page.locator('article.card');
		for (const [index, card] of available.entries()) {
			const titleLink = cards.nth(index).locator('.title a');
			await showMoreUntil(page, titleLink);
			await expect(titleLink).toHaveAttribute('href', `/provider/${card.providerProfileId}`);
			await expect(cards.nth(index).getByText('Available now')).toBeVisible();
		}
	});

	test('TC-DISC-01e: available heading uses full supply count, not page size', async ({ page }) => {
		await page.goto('/?limit=20');
		const headingLarge = page.getByRole('heading', { level: 2, name: /\d+ available now/i });
		await expect(headingLarge).toBeVisible();
		const labelLarge = (await headingLarge.textContent()) ?? '';

		await page.goto('/?limit=1');
		const headingSmall = page.getByRole('heading', { level: 2, name: /\d+ available now/i });
		await expect(headingSmall).toBeVisible();
		await expect(headingSmall).toHaveText(labelLarge);
	});

	test('TC-DISC-01b: remaining providers always shown below, never empty', async ({ page }) => {
		await page.goto('/');
		await expectDiscoveryResultsSummary(page);
		await expect(page.locator('article.card').first()).toBeVisible();
		await expect(page.getByRole('heading', { level: 2, name: /available now/i })).toBeVisible();
		await showMoreUntil(
			page,
			page.getByRole('heading', { level: 2, name: /^(More therapists|Therapists)$/ })
		);
		await expect(page.getByTestId('empty-search-state')).toHaveCount(0);
	});

	test('TC-DISC-01c: available cards have a clear current-status label', async ({
		page,
		browser
	}) => {
		await page.goto('/');
		await expect(page.locator('article.card').first().getByText('Available now')).toBeVisible();

		const { profileId, displayName } = await registerDiscProvider(page, page.request);
		await page.goto('/provider/dashboard');
		await setAvailabilityViaToggle(page, true);

		const anonContext = await browser.newContext();
		const anonPage = await anonContext.newPage();
		await anonPage.goto('/');
		const card = anonPage
			.locator('article.card')
			.filter({ has: anonPage.locator(`a[href="/provider/${profileId}"]`) });
		await expect(card).toBeVisible({ timeout: 15_000 });
		await expect(card.getByText('Available now')).toBeVisible({
			timeout: 15_000
		});
		await expect(anonPage.locator('article.card').first()).toContainText(displayName);
		await anonContext.close();
	});

	test('TC-DISC-01d: SSR meaningful content and interactivity budget', async ({ browser }) => {
		const context = await browser.newContext({ javaScriptEnabled: false });
		const page = await context.newPage();
		const response = await page.goto('/');
		expect(response?.ok()).toBe(true);

		const html = await page.content();
		expect(html).toContain('Find a massage therapist, right now.');
		expect(html).toContain('Lerato K.');
		expect(html).toContain('available now');
		await context.close();

		const interactive = await browser.newPage();
		const started = Date.now();
		await interactive.goto('/');
		await interactive.getByRole('heading', { level: 1 }).waitFor();
		await interactive.locator('article.card').first().waitFor();
		expect(Date.now() - started).toBeLessThan(3_000);
	});

	test('has no critical or serious axe violations', async ({ page }) => {
		await page.goto('/');
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
