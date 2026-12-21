import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { assertPrimaryListingLive } from './live-backend-assert';
import { registerAndPublishProvider as registerProviderViaSession } from './provider-session';
import { setAvailabilityViaToggle } from './availability-ui';

function homepageProviderCard(page: import('@playwright/test').Page, profileId: string) {
	return page.locator('article').filter({
		has: page.locator(`a[href="/provider/${profileId}"]`)
	});
}

async function registerAndPublishProvider(page: import('@playwright/test').Page) {
	const stamp = Date.now();
	const input = {
		name: 'Avail E2E',
		email: `e2e-avail-${stamp}@example.com`,
		phone: `082${String(stamp).slice(-7)}`,
		password: 'password123'
	};
	await registerProviderViaSession(page, page.request, input);
	const meRes = await page.request.get('/api/provider/me/profile');
	expect(meRes.ok()).toBeTruthy();
	const meBody = (await meRes.json()) as { data: { profileId: string } };
	return { profileId: meBody.data.profileId, displayName: input.name };
}

test.describe('US-AVAIL-01 one tap available', () => {
	test('TC-AVAIL-01a: single-tap set from dashboard and profile preview', async ({
		page,
		browser
	}) => {
		const { profileId, displayName } = await registerAndPublishProvider(page);

		const toggle = page.getByTestId('availability-toggle');
		await expect(toggle).toHaveAttribute('data-available', 'false');

		await setAvailabilityViaToggle(page, true);
		await expect(toggle).toHaveAttribute('data-available', 'true');

		const statusRes = await page.request.get('/api/availability/status/me');
		expect(statusRes.ok()).toBeTruthy();
		const statusBody = (await statusRes.json()) as {
			data: { availability: { state: string; setAt: string | null } };
		};
		expect(statusBody.data.availability.state).toBe('available');
		expect(statusBody.data.availability.setAt).toBeTruthy();

		await page.goto('/provider/profile/preview');
		const previewToggle = page.getByTestId('availability-toggle');
		await expect(previewToggle).toHaveAttribute('data-available', 'true');

		await assertPrimaryListingLive(page.request);
		const axe = await new AxeBuilder({ page }).analyze();
		expect(axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual(
			[]
		);

		const anonContext = await browser.newContext();
		const anonPage = await anonContext.newPage();
		await expect
			.poll(async () => {
				const search = await anonPage.request.get(
					`/api/discovery/search?q=${encodeURIComponent(displayName)}&available=1`
				);
				if (!search.ok()) return false;
				const body = (await search.json()) as { data: Array<{ providerProfileId: string }> };
				return body.data.some((card) => card.providerProfileId === profileId);
			})
			.toBe(true);
		await anonPage.goto(`/?q=${encodeURIComponent(displayName)}&available=1`);
		await expect(homepageProviderCard(anonPage, profileId).getByText(/Available now/)).toBeVisible({
			timeout: 15_000
		});
		await anonContext.close();
	});

	test('TC-AVAIL-01c: re-tap refreshes availability ordering', async ({ page, browser }) => {
		const { profileId } = await registerAndPublishProvider(page);
		const toggle = page.getByTestId('availability-toggle');

		await setAvailabilityViaToggle(page, true);

		const firstSet = (
			(await (await page.request.get('/api/availability/status/me')).json()) as {
				data: { availability: { setAt: string } };
			}
		).data.availability.setAt;

		await page.waitForTimeout(1_100);

		await setAvailabilityViaToggle(page, false);
		await setAvailabilityViaToggle(page, true);
		await page.reload();
		await expect(toggle).toHaveAttribute('data-available', 'true', { timeout: 15_000 });
		const secondSet = (
			(await (await page.request.get('/api/availability/status/me')).json()) as {
				data: { availability: { setAt: string } };
			}
		).data.availability.setAt;
		expect(new Date(secondSet).getTime()).toBeGreaterThan(new Date(firstSet).getTime());

		await page.reload();
		await expect(toggle).toHaveAttribute('data-available', 'true');

		const anonContext = await browser.newContext();
		const anonPage = await anonContext.newPage();
		await expect
			.poll(async () => {
				const search = await anonPage.request.get('/api/discovery/search?available=1');
				if (!search.ok()) return null;
				const body = (await search.json()) as { data: Array<{ providerProfileId: string }> };
				return body.data[0]?.providerProfileId ?? null;
			})
			.toBe(profileId);
		await anonPage.goto('/?available=1');
		const firstCardLink = anonPage.locator('article.card a[href^="/provider/"]').first();
		await expect(firstCardLink).toBeVisible({ timeout: 15_000 });
		await expect(firstCardLink).toHaveAttribute('href', `/provider/${profileId}`);
		await expect(homepageProviderCard(anonPage, profileId)).toBeVisible();
		await anonContext.close();
	});
});

test.describe('US-AVAIL-02 one tap im done', () => {
	test('TC-AVAIL-02a: single-tap clear removes provider from available-now surfaces', async ({
		page,
		browser
	}) => {
		const { profileId, displayName } = await registerAndPublishProvider(page);

		await setAvailabilityViaToggle(page, true);
		await expect
			.poll(async () => {
				const statusRes = await page.request.get('/api/availability/status/me');
				if (!statusRes.ok()) return '';
				const body = (await statusRes.json()) as {
					data: { availability: { state: string } };
				};
				return body.data.availability.state;
			})
			.toBe('available');

		const toggle = page.getByTestId('availability-toggle');
		await expect(toggle).toHaveAttribute('data-available', 'true');

		const anonContext = await browser.newContext();
		const anonPage = await anonContext.newPage();
		await expect
			.poll(
				async () => {
					const search = await anonPage.request.get(
						`/api/discovery/search?q=${encodeURIComponent(displayName)}&available=1`
					);
					if (!search.ok()) return false;
					const body = (await search.json()) as { data: Array<{ providerProfileId: string }> };
					return body.data.some((card) => card.providerProfileId === profileId);
				},
				{ timeout: 45_000 }
			)
			.toBe(true);
		await anonPage.goto(`/?q=${encodeURIComponent(displayName)}&available=1`);
		await expect
			.poll(
				async () =>
					homepageProviderCard(anonPage, profileId)
						.getByText(/Available now/)
						.isVisible(),
				{ timeout: 45_000 }
			)
			.toBe(true);
		await anonContext.close();

		const [clearResponse] = await Promise.all([
			page.waitForResponse(
				(response) =>
					response.url().includes('/provider/dashboard') && response.request().method() === 'POST'
			),
			page.getByTestId('availability-toggle').click()
		]);
		expect(clearResponse.ok(), await clearResponse.text()).toBeTruthy();

		const clearedToggle = page.getByTestId('availability-toggle');
		await expect(clearedToggle).toHaveAttribute('data-available', 'false');
		await expect(page.locator('form.availability-control').getByText("You're away")).toBeVisible();

		const statusRes = await page.request.get('/api/availability/status/me');
		expect(statusRes.ok()).toBeTruthy();
		const statusBody = (await statusRes.json()) as {
			data: { availability: { state: string } };
		};
		expect(statusBody.data.availability.state).toBe('not_available');

		await expect
			.poll(async () => {
				const search = await page.request.get(
					`/api/discovery/search?q=${encodeURIComponent(displayName)}&available=1`
				);
				if (!search.ok()) return null;
				const body = (await search.json()) as { data: Array<{ providerProfileId: string }> };
				return body.data.some((card) => card.providerProfileId === profileId);
			})
			.toBe(false);

		const anonAfter = await browser.newContext();
		const anonAfterPage = await anonAfter.newPage();
		await anonAfterPage.goto(`/provider/${profileId}`);
		await expect(anonAfterPage.getByText(/Available now/i)).toHaveCount(0);
		await anonAfter.close();

		await assertPrimaryListingLive(page.request);
		const axe = await new AxeBuilder({ page }).analyze();
		expect(axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual(
			[]
		);
	});
});
