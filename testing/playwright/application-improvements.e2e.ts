import { expect, test } from './e2e-fixtures';
import {
	SEED_DUAL_ROLE_EMAIL,
	SEED_DUAL_ROLE_PASSWORD,
	SEED_DUAL_ROLE_PROFILE_ID
} from '../../scripts/seed-core';
import { signInAdminViaLoginForm } from './admin-session';
import {
	SEED_SAFE02_AMARA_EMAIL,
	SEED_SAFE02_AMARA_PASSWORD
} from '../../scripts/seed-blocking-constants';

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

test('open mobile filters stay below the area control without horizontal overflow', async ({
	page
}) => {
	for (const path of ['/', '/massage-therapists/rosebank']) {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(path);
		const drawer = page.getByTestId('mobile-filter-drawer');
		await drawer.locator('summary').click();
		await expect(drawer.getByRole('link', { name: 'Verified only' })).toBeVisible();
		const area = await page
			.locator('.search-options')
			.locator(':scope > :first-child')
			.boundingBox();
		const filter = await drawer.boundingBox();
		expect(area).not.toBeNull();
		expect(filter).not.toBeNull();
		expect(filter!.y).toBeGreaterThanOrEqual(area!.y + area!.height);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			390
		);
	}
	await page.setViewportSize({ width: 1366, height: 860 });
	await page.goto('/');
	await expect(page.getByTestId('desktop-filter-panel')).toBeVisible();
});

test('conversation composer respects the mobile gutter and keeps a compact desktop send button', async ({
	page
}) => {
	await page.goto('/sign-in?returnTo=/messages&flow=sign-in');
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Email').fill(SEED_DUAL_ROLE_EMAIL);
	await page.getByLabel('Password').fill(SEED_DUAL_ROLE_PASSWORD);
	await page.locator('form button[type="submit"]').click();
	await expect(page).toHaveURL('/messages');
	await page.goto('/messages/01900000-0000-7000-8000-000000000881');
	await page.setViewportSize({ width: 390, height: 844 });
	const composer = page.locator('form.composer');
	const bounds = await composer.boundingBox();
	expect(bounds).not.toBeNull();
	expect(bounds!.x).toBeGreaterThanOrEqual(16);
	expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(374);
	await page.setViewportSize({ width: 1366, height: 860 });
	const send = await composer.getByRole('button', { name: 'Send', exact: true }).boundingBox();
	expect(send).not.toBeNull();
	expect(send!.width).toBeLessThan(200);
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

test('profile message links stay on the current host and the photo opens a keyboard accessible viewer', async ({
	page
}) => {
	for (const width of [390, 1366]) {
		await page.setViewportSize({ width, height: 860 });
		await page.goto(`/provider/${SEED_DUAL_ROLE_PROFILE_ID}`);
		await page.waitForLoadState('networkidle');
		const message = page.locator('a[href^="/sign-in?"]').first();
		await expect(message).toHaveCount(1);
		expect(await message.getAttribute('href')).toMatch(/^\/sign-in\?/);
		await page.getByRole('button', { name: /Expand photo of/ }).click();
		const viewer = page.getByRole('dialog');
		await expect(viewer).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(viewer).toBeHidden();
	}
});

test('provider inbox is paged and searchable on mobile and desktop', async ({ page }) => {
	await page.goto('/sign-in?returnTo=/messages&flow=sign-in');
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Email').fill(SEED_SAFE02_AMARA_EMAIL);
	await page.getByLabel('Password').fill(SEED_SAFE02_AMARA_PASSWORD);
	await page.locator('form button[type="submit"]').click();
	await expect(page).toHaveURL('/messages');
	for (const width of [390, 1366]) {
		await page.setViewportSize({ width, height: 860 });
		await page.goto('/messages?inbox=practice');
		await expect(page.getByRole('searchbox', { name: 'Find a conversation' })).toBeVisible();
		await expect(page.getByRole('navigation', { name: 'Filter practice messages' })).toBeVisible();
		expect(await page.locator('.thread-list > li').count()).toBeLessThanOrEqual(30);
	}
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
