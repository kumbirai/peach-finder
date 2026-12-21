import { expect, type APIRequestContext, type Page } from '@playwright/test';

/** Opens or continues a thread by messaging from the provider public profile. */
export async function openThreadWithProvider(
	seekerPage: Page,
	providerProfileId: string,
	firstMessage: string
): Promise<string> {
	await seekerPage.goto(`/provider/${providerProfileId}`, { waitUntil: 'domcontentloaded' });
	const messageLink = seekerPage
		.getByRole('group', { name: 'Contact actions' })
		.getByRole('link', { name: /^Message / });
	await expect(messageLink).toBeVisible({ timeout: 15_000 });
	await Promise.all([
		seekerPage.waitForURL(/\/messages\//, { timeout: 30_000 }),
		messageLink.click()
	]);

	const threadPath = new URL(seekerPage.url()).pathname;
	if (threadPath.startsWith('/messages/compose/')) {
		await sendMessageFromProfileComposer(seekerPage, firstMessage);
		await expect(seekerPage).toHaveURL(/\/messages\/[0-9a-f-]{36}/, { timeout: 15_000 });
	} else {
		const threadId = threadPath.split('/messages/')[1]!;
		await seekerPage.locator('[data-thread-ready="true"]').waitFor();
		await sendMessageInThread(seekerPage, firstMessage);
		return threadId;
	}

	await seekerPage.locator('[data-thread-ready="true"]').waitFor();
	return seekerPage.url().split('/messages/')[1]!;
}

/** Sends a follow-up message from an open thread view (`/messages/:id`). */
export async function sendMessageInThread(page: Page, body: string): Promise<void> {
	await page.locator('[data-thread-ready="true"]').waitFor({ timeout: 15_000 });
	await page.locator('form.composer').waitFor({ timeout: 15_000 });
	const composer = page.locator('#thread-composer');
	const responsePromise = page.waitForResponse(
		(res) =>
			/\/api\/messaging\/threads\/[^/]+\/messages$/.test(new URL(res.url()).pathname) &&
			res.request().method() === 'POST'
	);
	await composer.click();
	await composer.fill(body);
	await expect(composer).toHaveValue(body);
	await page.getByRole('button', { name: 'Send', exact: true }).click();
	const sendRes = await responsePromise;
	expect(sendRes.ok(), await sendRes.text()).toBeTruthy();
}

/** Sends from the profile compose flow (`/messages/compose/:providerId`). */
export async function sendMessageFromProfileComposer(page: Page, body: string): Promise<void> {
	await page.locator('form.composer[data-composer-ready="true"]').waitFor();
	await page.getByLabel('Your message').fill(body);
	await page.getByRole('button', { name: 'Send message' }).click();
	await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}/, { timeout: 15_000 });
}

/** Attempts first message from profile compose; returns HTTP status (blocked / hidden listings). */
export async function attemptSendFromProfileComposer(
	page: Page,
	providerProfileId: string,
	body: string
): Promise<number> {
	const composeVisible = await page
		.locator('form.composer[data-composer-ready="true"]')
		.isVisible({ timeout: 5_000 })
		.catch(() => false);
	if (!composeVisible) {
		const res = await page.request.post('/api/messaging/threads', {
			data: { providerProfileId, body }
		});
		return res.status();
	}
	await page.getByLabel('Your message').fill(body);
	await page.getByRole('button', { name: 'Send message' }).click();
	const navigated = await page
		.waitForURL(/\/messages\/[0-9a-f-]{36}/, { timeout: 10_000 })
		.then(() => true)
		.catch(() => false);
	return navigated ? 201 : 422;
}

/**
 * POST message with the caller's session cookies when the thread UI is hidden (e.g. after block).
 * Asserts server-side send rejection without requiring `[data-thread-ready]`.
 */
export async function attemptPostMessageInThread(
	request: APIRequestContext,
	threadId: string,
	body: string
): Promise<number> {
	const response = await request.post(`/api/messaging/threads/${threadId}/messages`, {
		data: { body }
	});
	return response.status();
}

/** Attempts to send in-thread and returns the HTTP status (for block/moderation negative paths). */
export async function attemptSendMessageInThread(page: Page, body: string): Promise<number> {
	await page.locator('form.composer').waitFor({ timeout: 15_000 });
	const responsePromise = page.waitForResponse(
		(res) =>
			/\/api\/messaging\/threads\/[^/]+\/messages$/.test(new URL(res.url()).pathname) &&
			res.request().method() === 'POST'
	);
	await page.getByLabel('Write a message').fill(body);
	await page.getByRole('button', { name: 'Send', exact: true }).click();
	return (await responsePromise).status();
}
