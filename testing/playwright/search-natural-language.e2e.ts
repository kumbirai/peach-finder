import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { assertPrimaryListingLive } from './live-backend-assert';

const BRD_QUERIES = [
	'Massage therapist available now',
	'Deep tissue massage near me',
	'Massage therapist available tonight',
	'Highly rated massage therapist',
	'Massage therapist who speaks Zulu'
] as const;

test.describe('US-DISC-02 search the way I would say it', () => {
	test('TC-DISC-02a: every BRD example query returns sensibly filtered results', async ({
		page
	}) => {
		for (const query of BRD_QUERIES) {
			await page.goto(`/?q=${encodeURIComponent(query)}`);
			await expect(page.getByText(/Showing \d+ of \d+ therapists?/i)).toBeVisible();
			await expect(page.locator('article.card').first()).toBeVisible();
			await expect(page.getByTestId('empty-search-state')).toHaveCount(0);
		}
	});

	test('TC-DISC-02b: identical result ordering across anonymous sessions', async ({ browser }) => {
		const query = 'Highly rated massage therapist';
		const contextA = await browser.newContext();
		const contextB = await browser.newContext();
		const pageA = await contextA.newPage();
		const pageB = await contextB.newPage();

		await pageA.goto(`/?q=${encodeURIComponent(query)}`);
		await pageB.goto(`/?q=${encodeURIComponent(query)}`);

		const namesA = await pageA.locator('article.card .title').allTextContents();
		const namesB = await pageB.locator('article.card .title').allTextContents();
		expect(namesA).toEqual(namesB);

		await contextA.close();
		await contextB.close();
	});

	test('TC-DISC-02c: derived filters render as removable chips', async ({ page }) => {
		await page.goto(`/?q=${encodeURIComponent('Massage therapist who speaks Zulu')}`);
		await expect(page).toHaveURL(/lang=zu/);
		const zuluApplied = page
			.getByTestId('applied-filter-summary')
			.getByRole('link', { name: /Speaks isiZulu.*remove/i });
		await expect(zuluApplied).toBeVisible();
		await zuluApplied.click();
		await expect(page).toHaveURL('/');
		const zuluFilter = page
			.getByTestId('desktop-filter-panel')
			.getByRole('link', { name: 'Speaks isiZulu', exact: true });
		await expect(zuluFilter).toBeVisible();
		await expect(zuluFilter).not.toHaveClass(/chip-selected/);
	});

	test('B-01: a place and a price become filters and the typed words are kept', async ({
		page
	}) => {
		const typed = 'swedish massage in sandton under R700';
		await page.goto('/');
		const search = page.getByRole('combobox', { name: 'Search therapists' });
		await search.fill(typed);
		await search.press('Enter');

		await expect(page).toHaveURL(
			(url) =>
				url.pathname === '/massage-therapists/sandton' &&
				url.searchParams.get('priceMax') === '70000' &&
				url.searchParams.getAll('tag').length === 1 &&
				!url.searchParams.has('q') &&
				!url.searchParams.has('area')
		);
		await expect(page.getByTestId('empty-search-state')).toHaveCount(0);
		await expect(page.locator('article.card').filter({ hasText: 'Naledi S.' })).toBeVisible();
		await expect(search).toHaveValue(typed);
		await expect(page.getByText(/Showing \d+ of \d+ therapists in Sandton/)).toBeVisible();
	});

	test('TC-DISC-VIS-03: search bar stays sticky while scrolling', async ({ page }) => {
		await page.goto('/');
		const sticky = page.locator('.search-sticky');
		const before = await sticky.boundingBox();
		await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
		const after = await sticky.boundingBox();
		expect(before?.y).toBeDefined();
		expect(after?.y).toBeDefined();
		expect(after!.y).toBeCloseTo(0, 0);
	});

	test('has no critical or serious axe violations on search results', async ({ page }) => {
		await page.goto(`/?q=${encodeURIComponent('Deep tissue massage near me')}`);
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
