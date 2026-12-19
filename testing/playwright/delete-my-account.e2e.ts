import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { assertPrimaryListingLive } from './live-backend-assert';
import { registerAndPublishProvider } from './provider-session';
import { registerAndVerifySeeker } from './seeker-session';
import {
	SEED_CORE_PRIMARY_PROFILE_ID,
	SEED_DUAL_ROLE_EMAIL,
	SEED_DUAL_ROLE_PASSWORD,
	SEED_DUAL_ROLE_PROFILE_ID
} from '../../scripts/seed-core';

async function signIn(
	page: import('@playwright/test').Page,
	email: string,
	password: string,
	returnTo = '/profile'
) {
	await page.goto(`/sign-in?returnTo=${encodeURIComponent(returnTo)}&flow=sign-in`);
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page).toHaveURL(new RegExp(returnTo.replace('/', '\\/')));
}

test.describe.configure({ mode: 'serial' });

test.describe('US-ACC-05 delete my account', () => {
	test('TC-ACC-05a: deletion requires a confirmation step', async ({ page, request }) => {
		test.setTimeout(90_000);
		const email = `confirm-step-${Date.now()}@example.com`;
		await registerAndVerifySeeker(page, request, email, 'password123', 'Confirm Step User');

		await page.getByRole('heading', { name: 'Delete account' }).scrollIntoViewIfNeeded();
		await expect(page.getByText(/billing, tax, and moderation records/i)).toBeVisible();
		await expect(page.getByText(/enter your password to confirm/i)).not.toBeVisible();
		await page.getByRole('link', { name: 'Delete my account' }).click();
		await expect(page).toHaveURL(/deleteConfirm=1/);
		await expect(page.getByText(/enter your password to confirm/i)).toBeVisible();
		await expect(page.getByRole('button', { name: 'Yes, delete my account' })).toBeEnabled();

		const rejected = await page.request.delete('/api/identity/account', {
			data: { password: 'password123', confirm: false }
		});
		expect(rejected.status()).toBe(422);
		const ping = await page.request.get('/api/session/ping');
		expect(ping.ok()).toBeTruthy();
	});

	test('TC-ACC-05c: provider inbox shows Deleted account after seeker deletes', async ({
		page,
		request
	}) => {
		const email = `seeker-delete-${Date.now()}@example.com`;
		const password = 'password123';
		const messageBody = `Message before account deletion ${Date.now()}`;

		await registerAndVerifySeeker(page, request, email, password, 'Seeker Delete E2E');

		const composeRes = await page.request.post('/api/messaging/threads', {
			data: {
				providerProfileId: SEED_DUAL_ROLE_PROFILE_ID,
				body: messageBody
			}
		});
		expect(composeRes.ok()).toBe(true);

		await page.goto('/profile?deleteConfirm=1');
		const deleteRes = await page.request.delete('/api/identity/account', {
			data: { password, confirm: true }
		});
		expect(deleteRes.ok()).toBe(true);

		await signIn(page, SEED_DUAL_ROLE_EMAIL, SEED_DUAL_ROLE_PASSWORD, '/provider/dashboard');
		const inbox = page.locator('section').filter({
			has: page.getByRole('heading', { name: 'Messages from seekers' })
		});
		const thread = inbox.locator('li').filter({ hasText: messageBody });
		await expect(thread.getByText('Deleted account')).toBeVisible();
		await expect(thread.getByText(messageBody)).toBeVisible();
	});

	test('profile delete section has no critical or serious axe violations', async ({
		page,
		request
	}) => {
		const email = `axe-delete-${Date.now()}@example.com`;
		await registerAndVerifySeeker(page, request, email, 'password123', 'Axe Delete User');
		await page.goto('/profile?deleteConfirm=1');
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});

	test('TC-ACC-05b: provider deletion unpublishes immediately', async ({ page, request }) => {
		test.setTimeout(120_000);
		const stamp = Date.now();
		const password = 'password123';
		const name = `Delete Pub ${stamp}`;
		await registerAndPublishProvider(page, page.request, {
			name,
			email: `e2e-delete-pub-${stamp}@example.com`,
			phone: `082${String(stamp).slice(-7)}`,
			password
		});

		const meRes = await page.request.get('/api/provider/me/profile');
		expect(meRes.ok()).toBeTruthy();
		const { profileId } = ((await meRes.json()) as { data: { profileId: string } }).data;

		await expect
			.poll(async () => {
				const search = await request.get(`/api/discovery/search?q=${encodeURIComponent(name)}`);
				if (!search.ok()) return false;
				const body = (await search.json()) as { data: Array<{ providerProfileId: string }> };
				return body.data.some((row) => row.providerProfileId === profileId);
			})
			.toBe(true);

		await page.goto('/profile?deleteConfirm=1');
		const deleteRes = await page.request.delete('/api/identity/account', {
			data: { password, confirm: true }
		});
		expect(deleteRes.ok()).toBe(true);

		const after = await request.get(`/api/discovery/search?q=${encodeURIComponent(name)}`);
		expect(after.ok()).toBeTruthy();
		const afterBody = (await after.json()) as { data: Array<{ providerProfileId: string }> };
		expect(afterBody.data.map((row) => row.providerProfileId)).not.toContain(profileId);

		const afterProfile = await request.get(`/api/provider/profile/${profileId}`);
		expect(afterProfile.status()).toBe(404);

		const seedProfile = await request.get(
			`/api/provider/profile/${SEED_CORE_PRIMARY_PROFILE_ID}`
		);
		expect(seedProfile.ok()).toBe(true);
	});
});
