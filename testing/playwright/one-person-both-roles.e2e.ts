import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { waitForAppReady } from './app-ready';
import { assertPrimaryListingLive } from './live-backend-assert';
import {
	SEED_DUAL_ROLE_EMAIL,
	SEED_DUAL_ROLE_PASSWORD,
	SEED_DUAL_ROLE_PROVIDER_INBOX_PREVIEW,
	SEED_DUAL_ROLE_PROVIDER_INBOX_SENDER
} from '../../scripts/seed-core';

async function expectDualRoleProviderInboxPreview(page: import('@playwright/test').Page) {
	await waitForAppReady(page);
	const inbox = page.locator('section').filter({
		has: page.getByRole('heading', { name: 'Messages from seekers' })
	});
	await expect(inbox.getByRole('link', { name: 'Open inbox →' })).toBeVisible();
	// Earlier suites message this profile, so the seeded thread can fall outside the dashboard's
	// recent window. Find it through the practice inbox search instead of by preview position.
	const practiceInbox = await page.context().newPage();
	try {
		await practiceInbox.goto(
			`/messages?search=${encodeURIComponent(SEED_DUAL_ROLE_PROVIDER_INBOX_SENDER)}`
		);
		await expect(practiceInbox.getByText(SEED_DUAL_ROLE_PROVIDER_INBOX_PREVIEW)).toBeVisible({
			timeout: 15_000
		});
	} finally {
		await practiceInbox.close();
	}
}

async function signInDualRole(page: import('@playwright/test').Page) {
	await page.goto('/sign-in?returnTo=/messages&flow=sign-in');
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Email').fill(SEED_DUAL_ROLE_EMAIL);
	await page.getByLabel('Password').fill(SEED_DUAL_ROLE_PASSWORD);
	await page.locator('form button[type="submit"]').click();
	await expect(page).toHaveURL('/messages');
}

test.describe('US-ACC-04 one person both roles', () => {
	test('seeker inbox stays inside a 320px screen', async ({ page }) => {
		await signInDualRole(page);
		await page.getByTestId('inbox-switch-client').click();
		await page.setViewportSize({ width: 320, height: 844 });
		const conversations = page.getByRole('region', { name: 'Conversations' });
		await expect(conversations).toBeVisible();
		await expect(page.getByRole('link', { name: /Amara T\./ })).toBeVisible();
		await page.evaluate(() => document.fonts.ready.then(() => undefined));
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			320
		);
		const link = page.getByRole('link', { name: /Amara T\./ });
		const box = await link.boundingBox();
		expect(box).not.toBeNull();
		expect(box!.x + box!.width).toBeLessThanOrEqual(320);
	});

	test('populated provider dashboard fits at phone widths', async ({ page }) => {
		await signInDualRole(page);
		await page.goto('/provider/dashboard');
		await expectDualRoleProviderInboxPreview(page);
		await expect(page.getByTestId('analytics-profile-views')).toBeVisible({ timeout: 30_000 });
		await page.evaluate(() => document.fonts.ready.then(() => undefined));
		for (const width of [320, 390]) {
			await page.setViewportSize({ width, height: 844 });
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
				width
			);
		}
	});

	test('TC-ACC-04a: explicit role switch with no data co-mingling', async ({ page }) => {
		await signInDualRole(page);
		await page.getByTestId('inbox-switch-client').click();

		const seekerConversation = page
			.getByRole('region', { name: 'Conversations' })
			.getByRole('link', { name: /Amara T\./ });
		await expect(seekerConversation).toBeVisible();
		await expect(page.getByText('Great Swedish session — seeker review only.')).not.toBeVisible();
		await expect(page.getByText(SEED_DUAL_ROLE_PROVIDER_INBOX_PREVIEW)).not.toBeVisible();

		await page.getByRole('link', { name: 'Account', exact: true }).click();
		await expect(page).toHaveURL(/\/profile/);
		await expect(page.getByText('Great Swedish session — seeker review only.')).toBeVisible();
		await expect(page.getByRole('group', { name: 'Switch role' })).toBeVisible();

		await page.getByRole('link', { name: 'Provider', exact: true }).click();
		await expect(page).toHaveURL((url) => url.pathname === '/provider/dashboard');
		await expectDualRoleProviderInboxPreview(page);
		await expect(page.getByTestId('analytics-profile-views')).toBeVisible({ timeout: 30_000 });
		await expect(seekerConversation).not.toBeVisible();
		await expect(page.getByText('Great Swedish session — seeker review only.')).not.toBeVisible();
		await expect(page.getByRole('group', { name: 'Switch role' })).toHaveCount(0);

		await page.getByRole('link', { name: 'Account', exact: true }).click();
		await page.getByRole('link', { name: 'Seeker', exact: true }).click();
		await expect(page).toHaveURL('/messages');
		await page.getByTestId('inbox-switch-client').click();
		await expect(seekerConversation).toBeVisible();

		const capsRes = await page.request.get('/api/identity/me/capabilities');
		expect(capsRes.ok()).toBe(true);
		const caps = (await capsRes.json()) as {
			data: { isSeeker: boolean; isProvider: boolean };
		};
		expect(caps.data.isSeeker).toBe(true);
		expect(caps.data.isProvider).toBe(true);
	});

	test('provider dashboard returns 403 for seeker-only accounts', async ({ page, request }) => {
		const email = `seeker-only-${Date.now()}@example.com`;
		await page.goto('/sign-in?flow=sign-up&returnTo=/profile');
		await page.locator('form[data-form-ready="true"]').waitFor();
		await page.getByLabel('Your name').fill('Seeker Only');
		await page.getByLabel('Email').fill(email);
		await page.getByLabel('Password').fill('password123');
		await page.locator('input[name="acceptedTerms"]').check();
		await page.getByRole('button', { name: 'Create account' }).click();
		await expect(page).toHaveURL((url) => url.pathname === '/profile');

		const cookies = await page.context().cookies();
		const session = cookies.find((c) => c.name === 'pf_session');
		expect(session).toBeTruthy();

		const dash = await request.get('/provider/dashboard', {
			headers: { cookie: `pf_session=${session!.value}` }
		});
		expect(dash.status()).toBe(403);
	});

	test('role switch surfaces have no critical or serious axe violations', async ({ page }) => {
		await signInDualRole(page);
		await page.getByRole('link', { name: 'Account', exact: true }).click();
		await expect(page).toHaveURL(/\/profile/);

		await assertPrimaryListingLive(page.request);
		let results = await new AxeBuilder({ page }).analyze();
		let serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);

		await page.getByRole('link', { name: 'Provider', exact: true }).click();
		await assertPrimaryListingLive(page.request);
		results = await new AxeBuilder({ page }).analyze();
		serious = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
		expect(serious).toEqual([]);
	});
});
