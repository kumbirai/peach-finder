import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { SEED_CORE_PRIMARY_PROFILE_ID } from '../../scripts/seed-core';
import { assertPrimaryListingLive } from './live-backend-assert';

const DRAFT = 'Hi Amara, are you free tomorrow afternoon?';

test.describe('US-ACC-02 sign up mid-action', () => {
	test('TC-ACC-02a: message interruption returns to compose with draft intact', async ({
		page
	}) => {
		const email = `e2e-${Date.now()}@example.com`;
		const profileUrl = `/provider/${SEED_CORE_PRIMARY_PROFILE_ID}`;

		await page.goto(profileUrl);
		await page.evaluate(
			({ id, draft }) => sessionStorage.setItem(`pf_message_draft_${id}`, draft),
			{ id: SEED_CORE_PRIMARY_PROFILE_ID, draft: DRAFT }
		);
		await page.reload();

		const message = page.getByRole('group', { name: 'Contact actions' }).getByRole('link', {
			name: /^Message /
		});
		await message.click();
		await expect(page).toHaveURL(/\/sign-in\?/);
		await expect(page).not.toHaveURL(/draft=/);
		await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
		await page.locator('form[data-form-ready="true"]').waitFor();

		await page.getByLabel('Your name').fill('E2E Seeker');
		await page.getByLabel('Email').fill(email);
		await page.getByLabel('Password').fill('password123');
		await page.locator('input[name="acceptedTerms"]').check();
		await page.getByRole('button', { name: 'Create account' }).click();

		await expect(page).toHaveURL(new RegExp(`/messages/compose/${SEED_CORE_PRIMARY_PROFILE_ID}$`));
		await expect(page.getByLabel('Your message')).toHaveValue(DRAFT, { timeout: 10_000 });
	});

	test('TC-ACC-02c: email verification gates first send then delivers held message', async ({
		page,
		request
	}) => {
		const email = `e2e-held-${Date.now()}@example.com`;
		const composeUrl = `/messages/compose/${SEED_CORE_PRIMARY_PROFILE_ID}`;

		await page.goto(
			`/sign-in?flow=sign-up&returnTo=${encodeURIComponent(composeUrl)}&action=message&providerProfileId=${SEED_CORE_PRIMARY_PROFILE_ID}`
		);
		await page.locator('form[data-form-ready="true"]').waitFor();
		await page.getByLabel('Your name').fill('Held Seeker');
		await page.getByLabel('Email').fill(email);
		await page.getByLabel('Password').fill('password123');
		await page.locator('input[name="acceptedTerms"]').check();
		await page.getByRole('button', { name: 'Create account' }).click();
		await expect(page).toHaveURL(new RegExp(`/messages/compose/`));

		await page.locator('form.composer[data-composer-ready="true"]').waitFor();
		const message = page.getByLabel('Your message');
		await message.fill(DRAFT);
		await expect(message).toHaveValue(DRAFT);
		await page.getByRole('button', { name: 'Send message' }).click();
		await expect(page.getByText(/deliver this message/i)).toBeVisible({ timeout: 10_000 });

		const tokenRes = await request.post('/api/dev/verification-token', {
			data: { email }
		});
		expect(tokenRes.ok()).toBe(true);
		const { data } = (await tokenRes.json()) as { data: { token: string } };

		await page.goto(`/verify-email?token=${data.token}&returnTo=${encodeURIComponent(composeUrl)}`);
		await page.getByRole('button', { name: 'Verify email' }).click();

		await expect(page).toHaveURL(new RegExp(`/messages/[^/]+$`));

		await expect
			.poll(async () => {
				const res = await request.get(
					`/api/dev/message-state?email=${encodeURIComponent(email)}&providerProfileId=${SEED_CORE_PRIMARY_PROFILE_ID}`
				);
				const json = (await res.json()) as { data: { messageCount: number } };
				return json.data.messageCount;
			})
			.toBe(1);

		await page.reload();
		await expect(page.getByText(DRAFT)).toBeVisible({ timeout: 10_000 });
	});

	test('TC-ACC-02d: interruption is exactly one screen', async ({ page, request }) => {
		test.setTimeout(90_000);
		const email = `e2e-one-screen-${Date.now()}@example.com`;

		await page.goto(`/provider/${SEED_CORE_PRIMARY_PROFILE_ID}`);
		await page.evaluate(
			({ id, draft }) => sessionStorage.setItem(`pf_message_draft_${id}`, draft),
			{ id: SEED_CORE_PRIMARY_PROFILE_ID, draft: DRAFT }
		);
		await page.reload();
		await page
			.getByRole('group', { name: 'Contact actions' })
			.getByRole('link', { name: /^Message / })
			.click();
		await expect(page).toHaveURL(/\/sign-in/);
		await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
		await expect(page.getByTestId('sign-in-action-context')).toContainText('Message');
		// No wizard step indicators / next buttons beyond sign-in|sign-up toggle
		await expect(page.getByRole('button', { name: 'Next' })).toHaveCount(0);

		if ((await page.getByLabel('Your name').count()) === 0) {
			await page.getByRole('link', { name: 'Create account' }).click();
		}
		await page.locator('form[data-form-ready="true"]').waitFor();
		await page.getByLabel('Your name').fill('One Screen Seeker');
		await page.getByLabel('Email').fill(email);
		await page.getByLabel('Password').fill('password123');
		await page.locator('input[name="acceptedTerms"]').check();
		await page.getByRole('button', { name: 'Create account' }).click();
		await expect(page).toHaveURL(new RegExp(`/messages/compose/${SEED_CORE_PRIMARY_PROFILE_ID}`));
		await expect(page.getByLabel('Your message')).toHaveValue(DRAFT, { timeout: 10_000 });

		await page.getByRole('button', { name: 'Send message' }).click();
		await expect(page.getByText(/deliver this message/i)).toBeVisible({ timeout: 10_000 });

		const tokenRes = await request.post('/api/dev/verification-token', { data: { email } });
		expect(tokenRes.ok()).toBeTruthy();
		const { data } = (await tokenRes.json()) as { data: { token: string } };
		await page.goto(
			`/verify-email?token=${data.token}&returnTo=${encodeURIComponent(`/messages/compose/${SEED_CORE_PRIMARY_PROFILE_ID}`)}`
		);
		await page.getByRole('button', { name: 'Verify email' }).click();

		await expect
			.poll(async () => {
				const res = await request.get(
					`/api/dev/message-state?email=${encodeURIComponent(email)}&providerProfileId=${SEED_CORE_PRIMARY_PROFILE_ID}`
				);
				const json = (await res.json()) as { data: { messageCount: number } };
				return json.data.messageCount;
			})
			.toBe(1);

		await page.goto(`/messages/compose/${SEED_CORE_PRIMARY_PROFILE_ID}`);
		await expect(page.getByText(DRAFT)).toBeVisible({ timeout: 10_000 });
	});

	test('sign-in screen has no critical or serious axe violations', async ({ page }) => {
		await page.goto(
			`/sign-in?returnTo=/provider/${SEED_CORE_PRIMARY_PROFILE_ID}&action=message&providerProfileId=${SEED_CORE_PRIMARY_PROFILE_ID}`
		);
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
