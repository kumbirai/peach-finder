import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { SEED_CORE_PRIMARY_PROFILE_ID } from '../../scripts/seed-core';
import type { SearchCard } from '../../src/lib/types/discovery';
import { waitForAppReady } from './app-ready';
import { areaLandingPathPattern } from './area-discovery-url';
import { assertPrimaryListingLive, assertSearchContainsProfile } from './live-backend-assert';
import { expectDiscoveryResultsSummary } from './discovery-results-summary';

const ROSEBANK = { latitude: -26.1448, longitude: 28.0416 };

async function clickNearMe(page: import('@playwright/test').Page) {
	await page.waitForLoadState('networkidle');
	const nearMe = page.getByTestId('near-me-button');
	await nearMe.scrollIntoViewIfNeeded();
	await nearMe.click();
}

test.describe('US-DISC-05 near me without giving up my privacy', () => {
	test('TC-DISC-05a: an existing location grant ranks nearby results on arrival', async ({
		page,
		context
	}) => {
		await context.grantPermissions(['geolocation']);
		await context.setGeolocation(ROSEBANK);
		await page.goto('/');
		await expect(page).toHaveURL(areaLandingPathPattern('rosebank'));
		await expect(page).not.toHaveURL(/lat=/);
		await expect(page).not.toHaveURL(/lng=/);
		await expect(page.getByTestId('proximity-active')).toBeVisible();
		await expect(page.getByTestId('proximity-status')).toHaveText('Near Rosebank');
		expect(await page.evaluate(() => localStorage.getItem('pf_recent_searches'))).toBeNull();

		const response = await page.request.get('/api/discovery/search?near=1&area=rosebank');
		expect(response.ok()).toBe(true);
		const { data: results } = (await response.json()) as { data: SearchCard[] };
		const hasAvailableNearby = results.some(
			(card) => !card.outsideLocalRadius && card.availability.state === 'available'
		);
		if (hasAvailableNearby) {
			await expect(page.getByRole('heading', { name: /available now nearby/ })).toBeVisible();
		} else {
			await expect(page.getByTestId('nobody-available-note')).toBeVisible();
		}
		if (results.some((card) => card.distanceKm != null)) {
			await expect(
				page.locator('[aria-label$="away"], [aria-label$="selected area"]').first()
			).toBeVisible();
		}
		const hasFartherMatches = results.some((card) => card.outsideLocalRadius);
		if (hasFartherMatches) {
			await expect(page.getByRole('heading', { name: 'Farther away' })).toBeVisible();
		}
		const expectedLinks = results.map((card) => `/provider/${card.providerProfileId}`);
		const listingLinks = page.locator('article.card .title a');
		await expect(listingLinks.first()).toBeVisible();
		const visibleCount = await listingLinks.count();
		expect(visibleCount).toBeGreaterThan(0);
		expect(visibleCount).toBeLessThanOrEqual(expectedLinks.length);
		expect(
			await listingLinks.evaluateAll((links) => links.map((link) => link.getAttribute('href')))
		).toEqual(expectedLinks.slice(0, visibleCount));
		expect(results[0]?.outsideLocalRadius).toBe(false);
		if (hasFartherMatches) {
			expect(results.at(-1)?.outsideLocalRadius).toBe(true);
		}
		await assertSearchContainsProfile(
			page.request,
			SEED_CORE_PRIMARY_PROFILE_ID,
			'?near=1&area=rosebank'
		);
	});

	test('a first visit waits for consent and lets the seeker choose and change an area', async ({
		page
	}) => {
		await page.addInitScript(() => {
			Object.defineProperty(navigator.geolocation, 'getCurrentPosition', {
				value: () => document.documentElement.setAttribute('data-location-requested', '')
			});
		});
		await page.goto('/');
		await page.getByRole('button', { name: 'Choose area' }).click();
		const area = page.getByRole('combobox', { name: 'Your area' });
		await expect(area).toBeFocused();
		await area.fill('Rosebank');
		await page.getByRole('option', { name: /^Rosebank\b/ }).click({ timeout: 10_000 });
		await expect(page.getByTestId('proximity-status')).toHaveText('Near Rosebank');
		await page.getByRole('button', { name: 'Change area' }).click();
		await area.fill('Cape Town');
		await page.getByRole('option', { name: /^Cape Town\b/ }).click({ timeout: 10_000 });
		await expect(page.getByTestId('proximity-status')).toHaveText('Near Cape Town');
		await expect(page.getByTestId('proximity-clear')).toBeFocused();
		await expect(page.locator('html[data-location-requested]')).toHaveCount(0);
	});

	test('clearing location preserves filters and survives reload with permission granted', async ({
		page,
		context
	}) => {
		await context.grantPermissions(['geolocation']);
		await context.setGeolocation(ROSEBANK);
		await page.goto('/?q=swedish&verified=1');
		await expect(page).toHaveURL(areaLandingPathPattern('rosebank'));
		await expect(page.getByTestId('proximity-status')).toHaveText('Near Rosebank');
		await page.getByTestId('proximity-clear').click();
		await expect(page).toHaveURL(
			(url) => url.pathname === '/' && url.searchParams.get('near') === '0'
		);
		await expect(page.getByTestId('proximity-active')).toHaveCount(0);
		await expect(page).toHaveURL(/verified=1/);
		await expect(page.getByRole('link', { name: 'swedish, remove filter' })).toBeVisible();
		await page.reload();
		await expect(page.getByTestId('near-me-button')).toBeVisible();
		await page.waitForLoadState('networkidle');
		await expect(page.getByTestId('proximity-active')).toHaveCount(0);
		await clickNearMe(page);
		await expect(page.getByTestId('proximity-status')).toHaveText('Near Rosebank');
	});

	test('a selected area survives a natural-language search and pagination', async ({
		page,
		context
	}) => {
		await context.grantPermissions(['geolocation']);
		await context.setGeolocation(ROSEBANK);
		await page.goto('/massage-therapists/cape-town?available=1&limit=2');
		await expect(page).toHaveURL(areaLandingPathPattern('cape-town'));
		await expect(page).toHaveURL(/limit=2/);
		await expect(page.locator('article.card')).toHaveCount(2);
		await waitForAppReady(page);
		await page.getByRole('link', { name: 'Show more therapists' }).click();
		const listingLinks = page.locator('article.card .title a');
		await expect(listingLinks).toHaveCount(4);
		const response = await page.request.get(
			'/api/discovery/search?available=1&area=cape-town&limit=4'
		);
		expect(response.ok()).toBe(true);
		const { data: results } = (await response.json()) as { data: SearchCard[] };
		expect(
			await listingLinks.evaluateAll((links) => links.map((link) => link.getAttribute('href')))
		).toEqual(results.map((card) => `/provider/${card.providerProfileId}`));
		await expect(page.getByTestId('proximity-status')).toContainText('Cape Town');
	});

	test('shows farther matches when the search has no matches near the selected area', async ({
		page
	}) => {
		await page.goto('/massage-therapists/rosebank?q=Nomsa');
		await expectDiscoveryResultsSummary(page);
		await expect(
			page.getByRole('status').filter({
				hasText:
					/No matching therapists within 25 km near Rosebank\. Showing therapists farther away\./i
			})
		).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Farther away' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Nomsa P.', exact: true })).toBeVisible();
	});

	test('a granted location beyond the supported area leaves broad results in place', async ({
		page,
		context
	}) => {
		await context.grantPermissions(['geolocation']);
		await context.setGeolocation({ latitude: 0, longitude: 0 });
		const lookup = page.waitForResponse(
			(response) => new URL(response.url()).pathname === '/api/discovery/nearest-area'
		);
		await page.goto('/');
		expect((await lookup).status()).toBe(404);
		await expect(page.getByTestId('proximity-active')).toHaveCount(0);
		await expect(page.locator('article.card').first()).toBeVisible();
		await clickNearMe(page);
		await expect(page.getByText(/could not find a supported area near you/i)).toBeVisible();
	});

	test('an initial device lookup can be superseded by selecting an area', async ({
		page,
		context
	}) => {
		await context.grantPermissions(['geolocation']);
		await context.setGeolocation(ROSEBANK);
		await page.goto('/');
		await expect(page.getByTestId('proximity-status')).toHaveText('Near Rosebank');
		await page.getByRole('button', { name: 'Change area' }).click();
		await page.getByRole('combobox', { name: 'Your area' }).fill('Cape Town');
		await page.getByRole('option', { name: /^Cape Town\b/ }).click({ timeout: 10_000 });
		await expect(page.getByTestId('proximity-status')).toHaveText('Near Cape Town');
	});

	test('TC-DISC-05b: denying location offers manual area entry', async ({ page }) => {
		await page.goto('/');
		await clickNearMe(page);
		await expect(page.getByTestId('manual-area-entry')).toBeVisible();
		await expect(page.getByText(/Location access was denied/)).toBeVisible();
		const area = page.getByRole('combobox', { name: 'Your area' });
		await expect(area).toBeFocused();
		await area.fill('zzzloremzz');
		await expect(page.getByText('No areas found.')).toBeVisible();
		await area.fill('cape town');
		await expect(page.getByRole('option', { name: /cape town/i })).toBeVisible();
		await area.press('ArrowDown');
		await expect(area).toHaveAttribute('aria-activedescendant', /manual-area-input-option-/);
		await area.press('Enter');
		await expect(page).toHaveURL(areaLandingPathPattern('cape-town'));
		await expect(page.getByTestId('proximity-status')).toHaveText('Near Cape Town');
		await expect(page.getByTestId('proximity-clear')).toBeVisible();
		await expect(
			page.locator('[aria-label$="away"], [aria-label$="selected area"]').first()
		).toBeVisible();
	});

	test('TC-DISC-05d: unresolved area slug keeps Near me control, not a false active state', async ({
		page
	}) => {
		await page.goto('/?near=1&area=nonexistent-slug-xyz');
		await expect(page.getByTestId('proximity-active')).not.toBeVisible();
		await expect(page.getByTestId('near-me-button')).toBeVisible();
		await expect(page.getByTestId('orphan-proximity-clear')).toBeVisible();
		await expect(page.locator('[data-intent-key="near"].chip-selected')).toHaveCount(0);
		await page.getByTestId('orphan-proximity-clear').click();
		await expect(page).toHaveURL('/?near=0');
		await expect(page.getByTestId('orphan-proximity-clear')).toHaveCount(0);
	});

	test('TC-DISC-05e: unavailable geolocation shows accurate manual-area hint', async ({
		page,
		context
	}) => {
		await context.grantPermissions(['geolocation']);
		const session = await context.newCDPSession(page);
		await session.send('Emulation.setGeolocationOverride');
		await page.goto('/');
		await clickNearMe(page);
		await expect(page.getByTestId('manual-area-entry')).toBeVisible();
		await expect(page.getByText(/Location is unavailable/)).toBeVisible();
	});

	test('TC-DISC-05f: unavailable geolocation resolves Rosebank via Set area', async ({
		page,
		context
	}) => {
		await context.grantPermissions(['geolocation']);
		const session = await context.newCDPSession(page);
		await session.send('Emulation.setGeolocationOverride');
		await page.goto('/');
		await clickNearMe(page);
		const area = page.getByRole('combobox', { name: 'Your area' });
		await area.fill('Rosebank');
		await expect(page.getByText('Could not look up areas')).toHaveCount(0);
		await expect(page.getByRole('option', { name: /rosebank/i })).toBeVisible();
		await page.getByRole('button', { name: 'Set area' }).click();
		await expect(page).toHaveURL(areaLandingPathPattern('rosebank'));
		await expect(page.getByTestId('proximity-status')).toHaveText('Near Rosebank');
	});

	test('has no critical or serious axe violations with proximity active', async ({
		page,
		context
	}) => {
		await context.grantPermissions(['geolocation']);
		await context.setGeolocation(ROSEBANK);
		await page.goto('/?near=1&area=rosebank');
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page }).analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
