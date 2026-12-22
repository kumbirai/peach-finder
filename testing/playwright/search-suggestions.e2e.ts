import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { suggestionRenderBudgetMs } from '../../src/lib/performance/cwv-budgets';
import { waitForAppReady } from './app-ready';
import { assertPrimaryListingLive } from './live-backend-assert';

const SEED_PROVIDER_NAMES = [
	'Amara T.',
	'Thandi M.',
	'Lerato K.',
	'Nomsa P.',
	'Zanele D.',
	'Sipho N.',
	'Ayanda R.',
	'Kagiso L.',
	'Naledi S.',
	'Boitumelo H.',
	'Mandla Z.',
	'Refilwe G.'
];

async function typeForSuggestions(page: import('@playwright/test').Page, text: string) {
	const input = page.getByRole('combobox', { name: 'Search therapists' });
	await input.click();
	await input.pressSequentially(text, { delay: 30 });
	await expect(page.getByTestId('search-suggestion').first()).toBeVisible({ timeout: 5000 });
}

test.describe('US-DISC-03 suggestions as I type', () => {
	test.beforeEach(async ({ page, request }) => {
		// Vite compiles this route on first hit. The budget starts at the keystroke, not at compile.
		await request.get('/api/discovery/suggest?q=de');
		await page.goto('/');
		await page.waitForLoadState('networkidle');
	});

	test('TC-DISC-03a: suggestions render quickly after typing a partial service term', async ({
		page
	}) => {
		await waitForAppReady(page);
		const input = page.getByRole('combobox', { name: 'Search therapists' });
		await input.click();
		await input.pressSequentially('de', { delay: 30 });
		const started = Date.now();
		await input.press('e');
		const firstSuggestion = page.getByTestId('search-suggestion').first();
		await expect(firstSuggestion).toContainText(/deep tissue/i);
		expect(Date.now() - started).toBeLessThan(suggestionRenderBudgetMs());
	});

	test('TC-DISC-03b: typing a provider name never surfaces individual provider names', async ({
		page
	}) => {
		const input = page.getByRole('combobox', { name: 'Search therapists' });
		await input.click();
		await input.pressSequentially('Amara T.', { delay: 30 });
		await page.waitForTimeout(200);
		const panel = page.getByTestId('search-suggestions-panel');
		if (await panel.isVisible()) {
			const suggestionTexts = await page.getByTestId('search-suggestion').allTextContents();
			for (const providerName of SEED_PROVIDER_NAMES) {
				expect(suggestionTexts.join(' ')).not.toContain(providerName);
			}
		} else {
			await expect(page.getByTestId('search-suggestion')).toHaveCount(0);
		}
	});

	test('selecting a suggestion navigates to search results', async ({ page }) => {
		await typeForSuggestions(page, 'deep');
		const suggestion = page.getByTestId('search-suggestion').filter({ hasText: /deep tissue/i });
		await expect(suggestion).toBeVisible();
		await suggestion.click();
		await expect(page).toHaveURL(/q=deep(\+|%20)tissue|tag=/i);
		await expect(page.locator('article.card').first()).toBeVisible();
	});

	test('clears stale suggestions immediately when the query prefix changes', async ({ page }) => {
		await typeForSuggestions(page, 'dee');
		await expect(
			page.getByTestId('search-suggestion').filter({ hasText: /deep tissue/i })
		).toBeVisible();
		const input = page.getByRole('combobox', { name: 'Search therapists' });
		// The skeleton can live for only the 50 ms debounce; record it with a MutationObserver so a
		// busy browser cannot miss it between selector polls.
		await page.evaluate(() => {
			const flags = window as unknown as { __sawSuggestionsSkeleton?: boolean };
			flags.__sawSuggestionsSkeleton = false;
			const observer = new MutationObserver(() => {
				if (!document.querySelector('.suggestions-skeleton')) return;
				flags.__sawSuggestionsSkeleton = true;
				observer.disconnect();
			});
			observer.observe(document.body, { childList: true, subtree: true });
		});
		await input.fill('ama');
		await expect
			.poll(() =>
				page.evaluate(
					() =>
						(window as unknown as { __sawSuggestionsSkeleton?: boolean }).__sawSuggestionsSkeleton
				)
			)
			.toBe(true);
		await expect(
			page.getByTestId('search-suggestion').filter({ hasText: /deep tissue/i })
		).toHaveCount(0);
	});

	test('shows skeleton suggestions panel while loading, not a bare spinner', async ({ page }) => {
		const input = page.getByRole('combobox', { name: 'Search therapists' });
		await input.click();
		await input.pressSequentially('de', { delay: 80 });
		const panel = page.getByTestId('search-suggestions-panel');
		await expect(panel).toBeVisible();
		await expect(page.locator('.suggestions-skeleton, .suggestion').first()).toBeVisible();
		await expect(page.locator('[role="status"][aria-busy="true"]')).toHaveCount(0);
	});

	test('has no critical or serious axe violations with suggestions open', async ({ page }) => {
		await typeForSuggestions(page, 'deep');
		await expect(page.getByTestId('search-suggestion').first()).toBeVisible();
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
