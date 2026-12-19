import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { assertPrimaryListingLive } from './live-backend-assert';
import {
	SEED_CORE_PRIMARY_PROFILE_ID,
	SEED_DUAL_ROLE_EMAIL,
	SEED_DUAL_ROLE_PASSWORD,
	SEED_DUAL_ROLE_PROFILE_ID
} from '../../scripts/seed-core';

function isProfilePage(url: URL): boolean {
	return url.pathname === '/profile';
}

async function expectProfilePage(
	page: import('@playwright/test').Page,
	timeout = 15_000
): Promise<void> {
	await expect(page).toHaveURL(isProfilePage, { timeout });
}

async function fetchDevVerificationToken(
	request: import('@playwright/test').APIRequestContext,
	email: string
): Promise<string> {
	for (let attempt = 0; attempt < 20; attempt++) {
		const tokenRes = await request.post('/api/dev/verification-token', { data: { email } });
		if (tokenRes.ok()) {
			const { data } = (await tokenRes.json()) as { data: { token: string } };
			return data.token;
		}
		await new Promise((resolve) => setTimeout(resolve, 250));
	}
	throw new Error(`Dev verification token unavailable for ${email}`);
}

async function registerAndVerifySeeker(
	page: import('@playwright/test').Page,
	request: import('@playwright/test').APIRequestContext,
	email: string,
	password: string,
	name: string
) {
	await page.goto('/sign-in?flow=sign-up&returnTo=/profile');
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Your name').fill(name);
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.locator('input[name="acceptedTerms"]').check();
	await page.getByRole('button', { name: 'Create account' }).click();
	await expectProfilePage(page);
	await page.waitForLoadState('domcontentloaded');

	const token = await fetchDevVerificationToken(request, email);
	await page.goto(`/verify-email?token=${token}&returnTo=/profile`, {
		waitUntil: 'domcontentloaded'
	});
	await page.getByRole('button', { name: 'Verify email' }).click();
	await expectProfilePage(page);
}

async function signIn(page: import('@playwright/test').Page, email: string, password: string) {
	await page.goto('/sign-in?flow=sign-in&returnTo=/profile');
	await page.locator('form[data-form-ready="true"]').waitFor();
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expectProfilePage(page);
}

async function openThreadWithProvider(
	seekerPage: import('@playwright/test').Page,
	providerProfileId: string,
	firstMessage: string
): Promise<string> {
	await seekerPage.goto(`/provider/${providerProfileId}`);
	await seekerPage
		.getByRole('group', { name: 'Contact actions' })
		.getByRole('link', { name: /^Message / })
		.click();
	await seekerPage.locator('form.composer[data-composer-ready="true"]').waitFor();
	const message = seekerPage.getByLabel('Your message');
	await message.fill(firstMessage);
	await expect(message).toHaveValue(firstMessage);
	await seekerPage.getByRole('button', { name: 'Send message' }).click();
	await expect(seekerPage).toHaveURL(/\/messages\/[0-9a-f-]{36}/, { timeout: 15_000 });
	await seekerPage.locator('[data-thread-ready="true"]').waitFor();
	return seekerPage.url().split('/messages/')[1]!;
}

test.describe('US-MSG-02 live conversation', () => {
	test.describe.configure({ mode: 'serial' });

	test('TC-MSG-02a: message arrives to online counterpart without manual refresh', async ({
		browser
	}) => {
		const providerContext = await browser.newContext();
		const seekerContext = await browser.newContext();
		const providerPage = await providerContext.newPage();
		const seekerPage = await seekerContext.newPage();

		const seekerEmail = `msg02a-${Date.now()}@example.com`;
		await registerAndVerifySeeker(
			seekerPage,
			seekerPage.request,
			seekerEmail,
			'password123',
			'Msg02a Seeker'
		);
		await signIn(providerPage, SEED_DUAL_ROLE_EMAIL, SEED_DUAL_ROLE_PASSWORD);

		const threadId = await openThreadWithProvider(
			seekerPage,
			SEED_DUAL_ROLE_PROFILE_ID,
			'Opening message'
		);

		await providerPage.goto(`/messages/${threadId}`);
		await expect(
			providerPage.getByTestId('message-bubble-inbound').filter({ hasText: 'Opening message' })
		).toBeVisible();

		await seekerPage.getByLabel('Write a message').fill('Are you free this afternoon?');
		await seekerPage.getByRole('button', { name: 'Send' }).click();

		await expect(
			providerPage.getByTestId('message-bubble-inbound').filter({
				hasText: 'Are you free this afternoon?'
			})
		).toBeVisible({ timeout: 3000 });

		await providerContext.close();
		await seekerContext.close();
	});

	test('TC-MSG-02b: sent/delivered/read states update live for sender', async ({ browser }) => {
		const providerContext = await browser.newContext();
		const seekerContext = await browser.newContext();
		const providerPage = await providerContext.newPage();
		const seekerPage = await seekerContext.newPage();

		const seekerEmail = `msg02b-${Date.now()}@example.com`;
		await registerAndVerifySeeker(
			seekerPage,
			seekerPage.request,
			seekerEmail,
			'password123',
			'Msg02b Seeker'
		);
		await signIn(providerPage, SEED_DUAL_ROLE_EMAIL, SEED_DUAL_ROLE_PASSWORD);

		const threadId = await openThreadWithProvider(
			seekerPage,
			SEED_DUAL_ROLE_PROFILE_ID,
			'Delivery state check'
		);

		const deliveryState = seekerPage.getByTestId('message-delivery-state').first();
		await expect(deliveryState).toContainText('Sent');

		await providerPage.goto(`/messages/${threadId}`);
		await expect(
			providerPage.getByTestId('message-bubble-inbound').filter({ hasText: 'Delivery state check' })
		).toBeVisible({ timeout: 5000 });

		await expect(deliveryState).toContainText(/Delivered|Read/, { timeout: 5000 });

		await providerContext.close();
		await seekerContext.close();
	});

	test('TC-MSG-02c: polling fallback still delivers messages', async ({ browser }) => {
		const providerContext = await browser.newContext();
		const seekerContext = await browser.newContext();
		const providerPage = await providerContext.newPage();
		const seekerPage = await seekerContext.newPage();

		const seekerEmail = `msg02c-${Date.now()}@example.com`;
		await registerAndVerifySeeker(
			seekerPage,
			seekerPage.request,
			seekerEmail,
			'password123',
			'Msg02c Seeker'
		);
		await signIn(providerPage, SEED_DUAL_ROLE_EMAIL, SEED_DUAL_ROLE_PASSWORD);

		const threadId = await openThreadWithProvider(
			seekerPage,
			SEED_DUAL_ROLE_PROFILE_ID,
			'First message'
		);

		await providerPage.goto(`/messages/${threadId}?forcePolling=1`);
		await expect(providerPage.getByTestId('thread-connection-notice')).toContainText(
			/delayed|checking for new ones/i
		);

		await seekerPage.getByLabel('Write a message').fill('Polling fallback check');
		await seekerPage.getByRole('button', { name: 'Send' }).click();

		await expect(
			providerPage
				.getByTestId('message-bubble-inbound')
				.filter({ hasText: 'Polling fallback check' })
		).toBeVisible({ timeout: 10_000 });

		await providerContext.close();
		await seekerContext.close();
	});

	test('thread view has no critical or serious axe violations', async ({ browser }) => {
		const context = await browser.newContext();
		const page = await context.newPage();
		const email = `msg02-axe-${Date.now()}@example.com`;

		await registerAndVerifySeeker(page, page.request, email, 'password123', 'Msg02 Axe');
		await openThreadWithProvider(page, SEED_CORE_PRIMARY_PROFILE_ID, 'Accessibility check');

		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);

		await context.close();
	});
});

test.describe('message history paging input', () => {
	test('a malformed before or cursor id is a validation error, not a server error', async ({
		browser
	}) => {
		const seekerContext = await browser.newContext();
		const seekerPage = await seekerContext.newPage();
		await registerAndVerifySeeker(
			seekerPage,
			seekerPage.request,
			`msg-paging-${Date.now()}@example.com`,
			'password123',
			'Paging Seeker'
		);
		const threadId = await openThreadWithProvider(
			seekerPage,
			SEED_DUAL_ROLE_PROFILE_ID,
			'Paging check message'
		);
		const base = `/api/messaging/threads/${threadId}/messages`;

		const latest = await seekerPage.request.get(base);
		expect(latest.ok(), await latest.text()).toBeTruthy();
		const latestBody = (await latest.json()) as { data: Array<{ id: string }> };
		const firstId = latestBody.data[0]!.id;

		for (const query of ['before=abc', 'cursor=abc', 'before=1%27%20or%201%3D1']) {
			const response = await seekerPage.request.get(`${base}?${query}`);
			expect(response.status(), query).toBe(422);
		}

		const older = await seekerPage.request.get(`${base}?before=${firstId}`);
		expect(older.ok(), await older.text()).toBeTruthy();
		expect(((await older.json()) as { data: unknown[] }).data).toEqual([]);

		await seekerContext.close();
	});
});

test.describe('US-MSG-03 quick-start prompts', () => {
	test('TC-MSG-03a: quick-start prompt inserts plain editable text into composer', async ({
		page
	}) => {
		test.setTimeout(90_000);
		const email = `msg03a-${Date.now()}@example.com`;
		await registerAndVerifySeeker(page, page.request, email, 'password123', 'Msg03a Seeker');
		await openThreadWithProvider(page, SEED_CORE_PRIMARY_PROFILE_ID, 'Opening message');

		const composer = page.getByLabel('Write a message');
		await expect(composer).toHaveValue('');
		const outboundBefore = await page.getByTestId('message-bubble-outbound').count();

		const promptButton = page.getByRole('button', { name: 'Are you available today?' });
		await expect(promptButton).toBeVisible();
		await promptButton.click();
		await expect(page.getByTestId('message-bubble-outbound')).toHaveCount(outboundBefore);
		await expect(composer).toHaveValue('Are you available today?');
		await expect(composer).toBeEditable();

		await composer.fill('Still drafting.');
		await page.getByTestId('quick-start-more-prompts').click();
		const afternoonPrompt = page.getByRole('button', { name: /free this afternoon/i });
		await expect(afternoonPrompt).toBeVisible();
		await afternoonPrompt.click();
		await expect(composer).toHaveValue('Still drafting. Are you free this afternoon?');

		await composer.fill('Are you available today at 3pm?');
		await expect(composer).toHaveValue('Are you available today at 3pm?');
		await page.getByRole('button', { name: 'Send' }).click();
		await expect(
			page
				.getByTestId('message-bubble-outbound')
				.filter({ hasText: 'Are you available today at 3pm?' })
		).toBeVisible({ timeout: 15_000 });
	});

	test('TC-MSG-03b: thread view has no booking widgets or structured controls', async ({
		page
	}) => {
		const email = `msg03b-${Date.now()}@example.com`;
		await registerAndVerifySeeker(page, page.request, email, 'password123', 'Msg03b Seeker');
		await openThreadWithProvider(page, SEED_CORE_PRIMARY_PROFILE_ID, 'Checking UI');

		await expect(page.getByRole('group', { name: 'Quick-start prompts' })).toBeVisible();
		await expect(page.getByRole('spinbutton')).toHaveCount(0);
		await expect(page.getByRole('combobox')).toHaveCount(0);
		await expect(page.locator('[data-booking], [data-slot-picker]')).toHaveCount(0);
		await expect(page.getByRole('button', { name: /confirm booking/i })).toHaveCount(0);
	});
});

test.describe('US-MSG-04 inbox at a glance', () => {
	test('TC-MSG-04a: thread list ordering, unread flags, and chrome badge', async ({ browser }) => {
		const providerContext = await browser.newContext();
		const seekerContext = await browser.newContext();
		const providerPage = await providerContext.newPage();
		const seekerPage = await seekerContext.newPage();

		const seekerEmail = `msg04a-${Date.now()}@example.com`;
		await registerAndVerifySeeker(
			seekerPage,
			seekerPage.request,
			seekerEmail,
			'password123',
			'Msg04a Seeker'
		);
		await signIn(providerPage, SEED_DUAL_ROLE_EMAIL, SEED_DUAL_ROLE_PASSWORD);

		const olderThreadId = await openThreadWithProvider(
			seekerPage,
			SEED_DUAL_ROLE_PROFILE_ID,
			'Older thread first'
		);
		await seekerPage.goto('/');

		const sendRes = await providerPage.request.post(
			`/api/messaging/threads/${olderThreadId}/messages`,
			{ data: { body: 'Unread provider reply for seeker' } }
		);
		expect(sendRes.ok()).toBeTruthy();

		await openThreadWithProvider(seekerPage, SEED_CORE_PRIMARY_PROFILE_ID, 'Newer thread second');

		await seekerPage.goto('/messages');
		const items = seekerPage.getByTestId('thread-list-item');
		await expect(items.first()).toContainText('Newer thread second');
		await expect(items.nth(1)).toContainText('Unread provider reply for seeker');
		await expect(
			items.filter({ hasText: 'Unread provider reply for seeker' }).getByTestId('unread-badge')
		).toBeVisible();
		await expect(
			seekerPage.getByRole('link', { name: /Messages/ }).getByTestId('unread-badge')
		).toBeVisible();

		await providerContext.close();
		await seekerContext.close();
	});
});

test.describe('US-MSG-05 on the clock (provider)', () => {
	test('TC-MSG-05a: onboarding and thread UI disclose response-time measurement', async ({
		browser
	}) => {
		const providerContext = await browser.newContext();
		const seekerContext = await browser.newContext();
		const providerPage = await providerContext.newPage();
		const seekerPage = await seekerContext.newPage();

		const seekerEmail = `msg05a-${Date.now()}@example.com`;
		await registerAndVerifySeeker(
			seekerPage,
			seekerPage.request,
			seekerEmail,
			'password123',
			'Msg05a Seeker'
		);
		await signIn(providerPage, SEED_DUAL_ROLE_EMAIL, SEED_DUAL_ROLE_PASSWORD);

		await providerPage.goto('/provider/onboarding?step=publish');
		await expect(providerPage.getByText(/first.?reply/i).first()).toBeVisible();
		await expect(providerPage.getByText(/measur/i).first()).toBeVisible();
		await expect(providerPage.getByText(/profile/i).first()).toBeVisible();

		const threadId = await openThreadWithProvider(
			seekerPage,
			SEED_DUAL_ROLE_PROFILE_ID,
			'Response-time disclosure check'
		);

		await providerPage.goto(`/messages/${threadId}`);
		const disclosure = providerPage.getByTestId('response-time-disclosure');
		await expect(disclosure).toBeVisible();
		await expect(disclosure).toContainText(/first.?reply/i);
		await expect(disclosure).toContainText(/measur/i);
		await expect(disclosure).toContainText(/profile/i);

		await providerContext.close();
		await seekerContext.close();
	});

	test('thread view hides response-time disclosure for seekers', async ({ page }) => {
		const email = `msg05-seeker-${Date.now()}@example.com`;
		await registerAndVerifySeeker(page, page.request, email, 'password123', 'Msg05 Seeker');
		await openThreadWithProvider(page, SEED_CORE_PRIMARY_PROFILE_ID, 'Seeker view check');
		await expect(page.getByTestId('response-time-disclosure')).toHaveCount(0);
	});
});

test.describe('US-MSG-06 safety is two taps away', () => {
	test('TC-MSG-06a: report and block reachable within two taps from thread header', async ({
		page
	}) => {
		test.setTimeout(90_000);
		const email = `msg06-${Date.now()}@example.com`;
		await registerAndVerifySeeker(page, page.request, email, 'password123', 'Msg06 Seeker');
		const threadId = await openThreadWithProvider(
			page,
			SEED_CORE_PRIMARY_PROFILE_ID,
			'Safety reachability check'
		);

		await expect(page.getByTestId('thread-safety-toggle')).toBeVisible();
		await page.getByTestId('thread-safety-toggle').click();
		const panel = page.getByTestId('thread-safety-panel');
		await expect(panel).toBeVisible();
		await expect(panel.getByTestId('thread-safety-report')).toBeVisible();
		await expect(panel.getByTestId('thread-safety-block')).toBeVisible();

		await assertPrimaryListingLive(page.request);
		const accessibilityScan = await new AxeBuilder({ page })
			.include('[data-testid="thread-safety-panel"]')
			.analyze();
		expect(
			accessibilityScan.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
		).toEqual([]);

		await panel.getByTestId('thread-safety-report').getByRole('button', { name: 'Report' }).click();
		const reportResponse = page.waitForResponse(
			(res) => res.url().includes('/api/trust/reports') && res.request().method() === 'POST'
		);
		await expect(page.getByRole('group', { name: 'Report reason' })).toBeVisible();
		await page
			.getByRole('group', { name: 'Report reason' })
			.getByRole('radio', { name: 'Harassment' })
			.check();
		await panel.getByRole('button', { name: 'Submit report' }).click();
		expect((await reportResponse).status()).toBe(201);
		await expect(panel).toContainText(/report submitted/i);

		await page.getByTestId('thread-safety-toggle').click();
		await page.getByTestId('thread-safety-toggle').click();
		await expect(panel).toBeVisible();
		await expect(panel.getByRole('button', { name: 'Report' })).toBeVisible();
		const blockButton = panel.getByRole('button', { name: /^Block / });
		await expect(blockButton).toBeVisible();
		await blockButton.click();
		await expect(panel.getByRole('button', { name: 'Confirm block' })).toBeVisible();
		await panel.getByRole('button', { name: 'Confirm block' }).click();
		await expect(panel).toContainText(/Blocked/);

		const blockedSend = await page.request.post(`/api/messaging/threads/${threadId}/messages`, {
			data: { body: 'Should be rejected after block' }
		});
		expect(blockedSend.status()).toBe(404);
	});

	test('TC-MSG-06c: provider can reach report and block from thread header', async ({
		browser
	}) => {
		test.setTimeout(90_000);
		const providerContext = await browser.newContext();
		const seekerContext = await browser.newContext();
		const providerPage = await providerContext.newPage();
		const seekerPage = await seekerContext.newPage();

		const seekerEmail = `msg06c-${Date.now()}@example.com`;
		await registerAndVerifySeeker(
			seekerPage,
			seekerPage.request,
			seekerEmail,
			'password123',
			'Msg06c Seeker'
		);
		await signIn(providerPage, SEED_DUAL_ROLE_EMAIL, SEED_DUAL_ROLE_PASSWORD);

		const threadId = await openThreadWithProvider(
			seekerPage,
			SEED_DUAL_ROLE_PROFILE_ID,
			'Provider safety reachability'
		);

		await providerPage.goto(`/messages/${threadId}`);
		await expect(providerPage.getByTestId('thread-safety-toggle')).toBeVisible();
		await providerPage.waitForLoadState('networkidle');
		await providerPage.getByTestId('thread-safety-toggle').click();
		const panel = providerPage.getByTestId('thread-safety-panel');
		await expect(panel).toBeVisible();
		await expect(panel.getByRole('button', { name: 'Report' })).toBeVisible();
		await expect(panel.getByRole('button', { name: /^Block / })).toBeVisible();

		await panel.getByRole('button', { name: 'Report' }).click();
		const reportResponse = providerPage.waitForResponse(
			(res) => res.url().includes('/api/trust/reports') && res.request().method() === 'POST'
		);
		await expect(providerPage.getByRole('group', { name: 'Report reason' })).toBeVisible();
		await providerPage
			.getByRole('group', { name: 'Report reason' })
			.getByRole('radio', { name: 'Harassment' })
			.check();
		await panel.getByRole('button', { name: 'Submit report' }).click();
		expect((await reportResponse).status()).toBe(201);
		await expect(panel).toContainText(/report submitted/i);

		await providerContext.close();
		await seekerContext.close();
	});
});
