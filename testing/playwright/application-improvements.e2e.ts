import { expect, test } from './e2e-fixtures';
import {
	SEED_DUAL_ROLE_EMAIL,
	SEED_DUAL_ROLE_PASSWORD,
	SEED_DUAL_ROLE_PROFILE_ID
} from '../../scripts/seed-core';
import { signInAdminViaLoginForm } from './admin-session';

test('mobile discovery shows the first therapist photo and name above the fold', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/');
	const name = page.locator('a[id^="search-result-"]').first();
	await expect(name).toBeVisible();
	const bounds = await name.boundingBox();
	expect(bounds).not.toBeNull();
	expect(bounds!.y + bounds!.height).toBeLessThan(760);
	await expect(page.locator('.discover-intro .intro-copy')).toBeHidden();
	await page.setViewportSize({ width: 320, height: 844 });
	await expect(page.locator('.discover-intro h1')).toHaveCSS('white-space', 'nowrap');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('desktop provider profile keeps contact actions available while reading', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto(`/provider/${SEED_DUAL_ROLE_PROFILE_ID}`);
	const contact = page.locator('aside.desktop-contact');
	await expect(contact).toBeVisible();
	await expect(contact.getByRole('link', { name: /message/i })).toBeVisible();
	await page.evaluate(() => window.scrollTo(0, 900));
	const bounds = await contact.boundingBox();
	expect(bounds).not.toBeNull();
	expect(bounds!.y).toBeGreaterThanOrEqual(0);
	expect(bounds!.y).toBeLessThan(100);
});

test('demand action opens a service draft with its search tag selected', async ({ page }) => {
	await page.goto('/sign-in?returnTo=/provider/dashboard&flow=sign-in');
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Email').fill(SEED_DUAL_ROLE_EMAIL);
	await page.getByLabel('Password').fill(SEED_DUAL_ROLE_PASSWORD);
	await page.locator('form button[type="submit"]').click();
	await expect(page).toHaveURL('/provider/dashboard');
	const sportsTagId = '01900000-0000-7000-8000-000000000203';
	await page.goto(`/provider/onboarding?step=services&edit=1&tag=${sportsTagId}`);
	await expect(page.getByLabel('Service name')).toHaveValue('Sports massage');
	await expect(page.getByRole('button', { name: 'Sports massage' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
});

test('admins can review an unmatched search term', async ({ page }) => {
	await page.goto('/?q=hot+stone');
	await expect(page.getByRole('heading', { name: /No therapists match/i })).toBeVisible();
	await signInAdminViaLoginForm(page, { returnTo: '/admin/search' });
	await expect(page.getByRole('heading', { name: 'Unmatched searches' })).toBeVisible();
	await expect(page.getByRole('cell', { name: 'hot stone' })).toBeVisible();
});
