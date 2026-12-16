import { expect, test, type APIRequestContext } from '@playwright/test';
import {
	SEED_DUAL_ROLE_EMAIL,
	SEED_DUAL_ROLE_PASSWORD,
	SEED_DUAL_ROLE_PROFILE_ID
} from '../../scripts/seed-core';

type ProjectedCard = {
	providerProfileId: string;
	availability: { state: string };
};

/** Default search pages at 20 and ranks available cards first, so a not-available profile is past page one once the catalog is crowded. */
async function findProjectedCard(
	request: APIRequestContext,
	profileId: string
): Promise<ProjectedCard | undefined> {
	let cursor: string | null = null;
	for (let pageIndex = 0; pageIndex < 20; pageIndex += 1) {
		const params = new URLSearchParams();
		if (cursor) params.set('cursor', cursor);
		const search = await request.get(`/api/discovery/search${params.size ? `?${params}` : ''}`);
		expect(search.ok(), await search.text()).toBeTruthy();
		const body = (await search.json()) as {
			data: ProjectedCard[];
			meta?: { nextCursor?: string | null };
		};
		const card = body.data.find((item) => item.providerProfileId === profileId);
		if (card) return card;
		cursor = body.meta?.nextCursor ?? null;
		if (!cursor) return undefined;
	}
	return undefined;
}

test.describe('LLD §2.4 availability projection repair', () => {
	test('dashboard set-available survives a corrupted projection after reconcile', async ({
		page,
		browser
	}) => {
		test.setTimeout(90_000);
		await page.goto('/sign-in?flow=sign-in&returnTo=/provider/dashboard');
		await page.locator('form[data-form-ready="true"]').waitFor();
		await page.getByLabel('Email').fill(SEED_DUAL_ROLE_EMAIL);
		await page.getByLabel('Password').fill(SEED_DUAL_ROLE_PASSWORD);
		await page.getByRole('button', { name: 'Sign in' }).click();
		await expect(page).toHaveURL((url) => url.pathname === '/provider/dashboard', {
			timeout: 15_000
		});

		const toggle = page.getByTestId('availability-toggle');
		await expect(toggle).toBeVisible();
		if ((await toggle.getAttribute('data-available')) !== 'true') {
			await toggle.click();
			await expect(toggle).toHaveAttribute('data-available', 'true', { timeout: 15_000 });
		}

		const setRes = await page.request.post('/api/availability/status');
		expect(setRes.ok(), await setRes.text()).toBeTruthy();

		expect(
			(await findProjectedCard(page.request, SEED_DUAL_ROLE_PROFILE_ID))?.availability.state
		).toBe('available');

		const corrupt = await page.request.post('/api/dev/search-projection-reconcile', {
			data: { action: 'corrupt_availability', providerProfileId: SEED_DUAL_ROLE_PROFILE_ID }
		});
		expect(corrupt.ok(), await corrupt.text()).toBeTruthy();

		expect(
			(await findProjectedCard(page.request, SEED_DUAL_ROLE_PROFILE_ID))?.availability.state
		).toBe('not_available');

		const reconcile = await page.request.post('/api/dev/search-projection-reconcile', {
			data: { action: 'reconcile' }
		});
		expect(reconcile.ok(), await reconcile.text()).toBeTruthy();

		expect(
			(await findProjectedCard(page.request, SEED_DUAL_ROLE_PROFILE_ID))?.availability.state
		).toBe('available');

		const anon = await browser.newContext();
		const home = await anon.newPage();
		await home.goto('/');
		const cardLink = home.locator(`a[href="/provider/${SEED_DUAL_ROLE_PROFILE_ID}"]`).first();
		await expect(cardLink).toBeVisible({ timeout: 15_000 });
		const cardRoot = cardLink.locator(
			'xpath=ancestor::*[.//*[@data-component="availability-pill"] or .//*[@data-testid="card-status"]][1]'
		);
		await expect(cardRoot.getByTestId('card-status')).toHaveCount(0);
		await expect(cardRoot.locator('[data-component="availability-pill"]')).toBeVisible();
		await anon.close();
	});
});
