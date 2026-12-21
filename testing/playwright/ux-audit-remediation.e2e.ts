import { expect, test } from './e2e-fixtures';
import { assertPrimaryListingLive } from './live-backend-assert';
import { selectRegistrationArea } from './provider-session';
import {
	SEED_DUAL_ROLE_EMAIL,
	SEED_DUAL_ROLE_PASSWORD,
	SEED_DUAL_ROLE_PROFILE_ID
} from '../../scripts/seed-core';

test.describe('Release UX audit remediations (Dec 2026)', () => {
	test('PF-04: unmatched keyword shows edit search with query preserved', async ({ page }) => {
		await page.goto('/?q=zxqv987');
		await expect(page.getByTestId('empty-search-state')).toBeVisible();
		const edit = page.getByTestId('edit-search-action').getByRole('link', { name: 'Edit search' });
		await expect(edit).toBeVisible();
		await expect(edit).toHaveAttribute('href', /q=zxqv987/);
		await expect(edit).toHaveAttribute('href', /discovery-search/);
		await expect(page.getByRole('link', { name: 'Clear search' })).toBeVisible();
	});

	test('PF-01: proximity available count stays within the nearby total', async ({
		page,
		request
	}) => {
		await assertPrimaryListingLive(request);
		const response = await request.get('/api/discovery/search?area=sea-point&limit=50');
		expect(response.ok()).toBeTruthy();
		const body = (await response.json()) as {
			meta: { availableTotalCount: number | null; localMatchCount: number | null };
		};
		expect(body.meta.localMatchCount).not.toBeNull();
		expect(body.meta.availableTotalCount).not.toBeNull();
		expect(body.meta.availableTotalCount!).toBeLessThanOrEqual(body.meta.localMatchCount!);

		await page.goto('/massage-therapists/sea-point');
		const summary = page.locator('[data-testid="discovery-results-status"] .results-summary');
		await expect(summary).toBeVisible();
		const summaryText = (await summary.textContent()) ?? '';
		const nearbyMatch = summaryText.match(/(\d+) therapists? near/i);
		const heading = page.getByRole('heading', { name: /available now nearby/i });
		if (await heading.isVisible().catch(() => false)) {
			const headingText = (await heading.textContent()) ?? '';
			const availableMatch = headingText.match(/^(\d+)/);
			if (nearbyMatch && availableMatch) {
				expect(Number(availableMatch[1])).toBeLessThanOrEqual(Number(nearbyMatch[1]));
			}
		}
	});

	test('PF-06: server-rejected phone focuses the mobile field at 320px', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 720 });
		await page.goto('/provider/register');
		await page.locator('form[action="?/register"][data-form-ready="true"]').waitFor();
		await page.getByLabel('Your name').fill('UX Audit Provider');
		await page.getByLabel('Email').fill(`pf06-${Date.now()}@example.com`);
		await page.getByLabel('Mobile number').fill('123');
		await selectRegistrationArea(page);
		await page.getByLabel('Password').fill('password123');
		await page.locator('input[name="acceptedTerms"]').check();
		await page.getByRole('button', { name: 'Continue' }).click();
		await expect(page.locator('#phone')).toBeFocused();
		await expect(page.locator('#phone')).toHaveAttribute('aria-invalid', 'true');
	});

	test('PF-11: invalid reset link uses error heading and hides the password form', async ({
		page
	}) => {
		await page.goto('/reset-password?token=00000000-0000-4000-8000-000000000000');
		await expect(
			page.getByRole('heading', { name: 'This reset link is no longer usable' })
		).toBeVisible();
		await expect(page.getByRole('link', { name: 'Request a new link' })).toBeVisible();
		await expect(page.locator('input[name="newPassword"]')).toHaveCount(0);
	});

	test('PF-02: Jordan seeded review matches the public profile rating summary', async ({
		page
	}) => {
		await page.goto(`/provider/${SEED_DUAL_ROLE_PROFILE_ID}`);
		await expect(page.getByTestId('profile-rating')).not.toContainText('No reviews yet');
		await expect(page.getByTestId('profile-reviews')).toBeVisible();
		await expect(page.getByTestId('profile-review-item').first()).toBeVisible();
	});

	test('PF-12: provider preview labels management separately from the listing', async ({
		page
	}) => {
		await page.goto('/sign-in?returnTo=/provider/profile/preview&flow=sign-in');
		await page.locator('form[data-form-ready="true"]').waitFor();
		await page.getByLabel('Email').fill(SEED_DUAL_ROLE_EMAIL);
		await page.getByLabel('Password').fill(SEED_DUAL_ROLE_PASSWORD);
		await page.locator('form button[type="submit"]').click();
		await expect(page).toHaveURL('/provider/profile/preview');
		await expect(
			page.getByRole('heading', { name: 'Provider controls', exact: true })
		).toBeVisible();
	});

	test('PF-09: expired billing links share the same recovery treatment', async ({ page }) => {
		await page.goto('/sign-in?returnTo=/provider/dashboard&flow=sign-in');
		await page.locator('form[data-form-ready="true"]').waitFor();
		await page.getByLabel('Email').fill(SEED_DUAL_ROLE_EMAIL);
		await page.getByLabel('Password').fill(SEED_DUAL_ROLE_PASSWORD);
		await page.locator('form button[type="submit"]').click();
		await expect(page).toHaveURL('/provider/dashboard');

		for (const path of [
			'/provider/billing/payment-method/hosted',
			'/provider/billing/payment-method/complete'
		]) {
			await page.goto(path);
			await expect(page.getByRole('heading', { name: 'Payment setup interrupted' })).toBeVisible();
			await expect(page.getByText('No charge was made')).toBeVisible();
			await expect(page.getByRole('link', { name: 'Back to billing' })).toBeVisible();
			await expect(page.getByRole('link', { name: 'Restart payment setup' })).toBeVisible();
		}
	});

	test('PF-05: dual-role inbox switch keeps both inboxes on Messages', async ({ page }) => {
		await page.goto('/sign-in?returnTo=/messages&flow=sign-in');
		await page.locator('form[data-form-ready="true"]').waitFor();
		await page.getByLabel('Email').fill(SEED_DUAL_ROLE_EMAIL);
		await page.getByLabel('Password').fill(SEED_DUAL_ROLE_PASSWORD);
		await page.locator('form button[type="submit"]').click();
		await expect(page).toHaveURL('/messages');

		await expect(page.getByTestId('inbox-switch-practice')).toHaveAttribute('aria-current', 'page');
		await expect(page.getByRole('heading', { name: /^Practice messages/ })).toBeVisible();
		await page.getByTestId('inbox-switch-client').click();
		await expect(page).toHaveURL('/messages?inbox=client');
		await expect(page.getByTestId('inbox-switch-client')).toHaveAttribute('aria-current', 'page');
		await page.getByTestId('inbox-switch-practice').click();
		await expect(page).toHaveURL('/messages?inbox=practice');
		await expect(page.getByTestId('inbox-switch-practice')).toHaveAttribute('aria-current', 'page');
	});
});
