import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { SEED_VIEW_05_REVIEW_COUNT } from '../../scripts/seed-core';
import { assertPrimaryListingLive } from './live-backend-assert';
import { restorePrimaryListing } from './restore-primary-listing';

const AMARA_NEAR_ROSEBANK = '/massage-therapists/rosebank?q=deep+tissue';

test.describe('US-DISC-08 cards I can shortlist from', () => {
	test.use({ viewport: { width: 360, height: 800 } });

	test('TC-DISC-08a: result cards expose every shortlist field', async ({ page, browser }) => {
		await restorePrimaryListing(browser);
		await assertPrimaryListingLive(page.request);
		await page.goto(AMARA_NEAR_ROSEBANK);
		const amaraCard = page.locator('article.card').filter({ hasText: 'Amara T.' });
		await expect(amaraCard).toBeVisible({ timeout: 15_000 });

		await expect(amaraCard.locator('.photo-wrap')).toBeVisible();
		await expect(amaraCard.getByRole('heading', { level: 3, name: 'Amara T.' })).toBeVisible();
		await expect(amaraCard.getByTestId('card-intro')).toContainText(/deep tissue/i);
		await expect(amaraCard.getByText(/Available now/i)).toBeVisible();
		await expect(amaraCard.getByText('Identity verified')).toBeVisible();
		await expect(amaraCard.getByText(/4\.9/)).toBeVisible();
		await expect(
			amaraCard.getByText(new RegExp(`${SEED_VIEW_05_REVIEW_COUNT + 1} reviews`))
		).toBeVisible();
		await expect(amaraCard.getByText(/From R650/)).toBeVisible();
		await expect(amaraCard.getByTestId('card-languages')).toContainText('English');
		await expect(amaraCard.locator('.meta')).toContainText('Rosebank');
		await expect(amaraCard.getByRole('link', { name: /Message Amara/i })).toBeVisible();
	});

	test('TC-DISC-08a: unavailable cards show a neutral activity signal and contact action', async ({
		page
	}) => {
		await page.goto('/?q=Nomsa');
		const unavailableCard = page.locator('article.card').filter({ hasText: 'Nomsa P.' });
		await expect(unavailableCard).toBeVisible({ timeout: 15_000 });
		await expect(unavailableCard.getByTestId('card-status')).toContainText(
			/Active this week|Away right now/
		);
		await expect(unavailableCard.getByText('Not available')).toHaveCount(0);
		await expect(unavailableCard.getByRole('link', { name: /Message /i })).toBeVisible();
	});

	test('TC-DISC-08b: photo pills stay legible and message action meets touch target at 360px', async ({
		page
	}) => {
		await page.goto('/');
		const card = page.locator('article.card').first();
		await expect(card.locator('.photo-scrim')).toBeVisible();

		const status = card.locator(
			'[data-component="availability-pill"], [data-testid="card-status"]'
		);
		await expect(status).toBeVisible();
		await expect(status.locator('.text')).toBeVisible();

		const message = card.getByRole('link', { name: /Message /i });
		const messageBox = await message.boundingBox();
		expect(messageBox?.height ?? 0).toBeGreaterThanOrEqual(44);
		expect(messageBox?.width ?? 0).toBeGreaterThanOrEqual(44);
	});

	test('message action routes anonymous users to sign-in', async ({ page }) => {
		await assertPrimaryListingLive(page.request);
		await page.goto(AMARA_NEAR_ROSEBANK);
		await page
			.locator('article.card')
			.filter({ hasText: 'Amara T.' })
			.getByRole('link', { name: /Message Amara/i })
			.click();
		await expect(page).toHaveURL(/\/sign-in\?/);
	});

	test('has no critical or serious axe violations on shortlist cards', async ({ page }) => {
		await page.goto('/');
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
