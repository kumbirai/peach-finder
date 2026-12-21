import { expect, test } from './e2e-fixtures';
import { waitForAppReady } from './app-ready';
import {
	SEED_DUAL_ROLE_EMAIL,
	SEED_DUAL_ROLE_PASSWORD,
	SEED_DUAL_ROLE_PROFILE_ID
} from '../../scripts/seed-core';
import { registerAndVerifySeeker, signInSeeker } from './seeker-session';

test.describe('LLD §2.5 WS drop poll fallback without duplicates', () => {
	test('a message sent after the socket drops appears once via poll', async ({ browser }) => {
		test.setTimeout(90_000);
		const providerContext = await browser.newContext();
		const seekerContext = await browser.newContext();
		const providerPage = await providerContext.newPage();
		const seekerPage = await seekerContext.newPage();

		await providerPage.addInitScript(() => {
			const Orig = window.WebSocket;
			const sockets: WebSocket[] = [];
			window.WebSocket = class extends Orig {
				constructor(url: string | URL, protocols?: string | string[]) {
					super(url, protocols);
					sockets.push(this);
				}
			} as typeof WebSocket;
			(window as Window & { __pfCloseSockets?: () => void }).__pfCloseSockets = () => {
				for (const socket of sockets) socket.close();
			};
		});

		const email = `ws-drop-${Date.now()}@example.com`;
		await registerAndVerifySeeker(
			seekerPage,
			seekerPage.request,
			email,
			'password123',
			'Ws Drop Seeker'
		);
		await signInSeeker(providerPage, SEED_DUAL_ROLE_EMAIL, SEED_DUAL_ROLE_PASSWORD, '/profile');

		await seekerPage.goto(`/provider/${SEED_DUAL_ROLE_PROFILE_ID}`);
		await waitForAppReady(seekerPage);
		await seekerPage
			.getByRole('group', { name: 'Contact actions' })
			.getByRole('link', { name: /^Message / })
			.click();
		await seekerPage.locator('form.composer[data-composer-ready="true"]').waitFor();
		const message = seekerPage.getByLabel('Your message');
		await message.fill('Before drop');
		await expect(message).toHaveValue('Before drop');
		await seekerPage.getByRole('button', { name: 'Send message' }).click();
		await expect(seekerPage).toHaveURL(/\/messages\/[0-9a-f-]{36}/, { timeout: 15_000 });
		const threadId = seekerPage.url().split('/messages/')[1]!;

		await providerPage.goto(`/messages/${threadId}`);
		await expect(
			providerPage.getByTestId('message-bubble-inbound').filter({ hasText: 'Before drop' })
		).toBeVisible();

		await providerPage.evaluate(() => {
			(window as Window & { __pfCloseSockets?: () => void }).__pfCloseSockets?.();
		});

		await seekerPage.getByLabel('Write a message').fill('After socket drop');
		await seekerPage.getByRole('button', { name: 'Send' }).click();

		const inbound = providerPage
			.getByTestId('message-bubble-inbound')
			.filter({ hasText: 'After socket drop' });
		await expect(inbound).toBeVisible({ timeout: 20_000 });
		await expect(inbound).toHaveCount(1);

		await providerContext.close();
		await seekerContext.close();
	});
});
