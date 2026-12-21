import { expect, test } from './e2e-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { SEED_CORE_PRIMARY_PROFILE_ID } from '../../scripts/seed-core';
import { assertPrimaryListingLive } from './live-backend-assert';
import { restorePrimaryListing } from './restore-primary-listing';
import { signInAdminViaLoginForm, unpublishProviderViaModerationPanel } from './admin-session';

const PLATFORM_CONFIG_TARGET_ID = '00000000-0000-7000-8000-000000000000';

test.describe('US-ADMIN-07 everything I do is on the record', () => {
	test('TC-ADMIN-07a: admin actions appear in the audit viewer with full fields', async ({
		page,
		browser
	}) => {
		test.setTimeout(90_000);
		await restorePrimaryListing(browser);

		try {
			await signInAdminViaLoginForm(page);
			await unpublishProviderViaModerationPanel(page, {
				providerProfileId: SEED_CORE_PRIMARY_PROFILE_ID,
				reason: 'Live-stack audit trail verification.'
			});
			const effect = await page.request.post('/api/dev/moderation-effect-dispatch');
			expect(effect.ok(), await effect.text()).toBeTruthy();

			const apiAudit = await page.request.get(
				`/admin/api/audit?targetType=provider_profile&targetId=${SEED_CORE_PRIMARY_PROFILE_ID}`
			);
			expect(apiAudit.ok(), await apiAudit.text()).toBeTruthy();
			const apiBody = (await apiAudit.json()) as {
				data: Array<{
					action: string;
					actorDisplayName: string;
					reason: string | null;
					targetType: string;
					targetId: string;
					occurredAt: string;
				}>;
			};
			const entry = apiBody.data.find((row) => row.action === 'moderation.unpublish');
			expect(entry).toBeDefined();
			expect(entry!.actorDisplayName).toBeTruthy();
			expect(entry!.reason).toBe('Live-stack audit trail verification.');
			expect(entry!.targetType).toBe('provider_profile');
			expect(entry!.targetId).toBe(SEED_CORE_PRIMARY_PROFILE_ID);
			expect(entry!.occurredAt).toBeTruthy();

			await page.goto(
				`/admin/audit?targetType=provider_profile&targetId=${SEED_CORE_PRIMARY_PROFILE_ID}`
			);
			await expect(page.getByTestId('admin-audit-log')).toBeVisible();
			const row = page
				.getByTestId('audit-log-entry')
				.filter({ hasText: 'moderation.unpublish' })
				.first();
			await expect(row).toBeVisible();
			await expect(row.getByTestId('audit-actor')).not.toBeEmpty();
			await expect(row.getByTestId('audit-reason')).toContainText(
				'Live-stack audit trail verification.'
			);
		} finally {
			await restorePrimaryListing(browser);
		}
	});

	test('TC-ADMIN-07b: no API path can modify audit entries', async ({ page }) => {
		await signInAdminViaLoginForm(page);

		const list = await page.request.get(
			`/admin/api/audit?targetType=provider_profile&targetId=${SEED_CORE_PRIMARY_PROFILE_ID}`
		);
		expect(list.ok()).toBeTruthy();
		const body = (await list.json()) as { data: Array<{ id: string }> };
		const entryId = body.data[0]?.id;
		expect(entryId).toBeTruthy();

		const patch = await page.request.patch(`/admin/api/audit?id=${entryId}`, {
			data: { reason: 'tampered' }
		});
		expect(patch.status()).toBe(405);

		const del = await page.request.delete(`/admin/api/audit?id=${entryId}`);
		expect(del.status()).toBe(405);
	});

	test('invalid audit cursor returns validation error', async ({ page }) => {
		await signInAdminViaLoginForm(page);

		const response = await page.request.get(
			`/admin/api/audit?targetType=provider_profile&targetId=${SEED_CORE_PRIMARY_PROFILE_ID}&cursor=not-a-valid-cursor`
		);
		expect(response.status()).toBe(422);
	});

	test('a well-formed cursor with a non-UUID id is rejected, not a server error', async ({
		page
	}) => {
		await signInAdminViaLoginForm(page);
		const cursor = Buffer.from(
			JSON.stringify({ occurredAt: '2026-09-06T12:00:00.000Z', id: 'x' }),
			'utf8'
		).toString('base64url');

		const target = await page.request.get(
			`/admin/api/audit?targetType=provider_profile&targetId=${SEED_CORE_PRIMARY_PROFILE_ID}&cursor=${cursor}`
		);
		expect(target.status()).toBe(422);
		const recent = await page.request.get(`/admin/api/audit/recent?cursor=${cursor}`);
		expect(recent.status()).toBe(422);
	});

	test('target filters combine with action and date filters on the page and the CSV', async ({
		page
	}) => {
		await signInAdminViaLoginForm(page, { returnTo: '/admin/config' });
		const trialField = page
			.getByTestId('config-field-listing-billing.trial_period_days')
			.getByRole('textbox');
		await trialField.fill('21');
		await page.getByRole('button', { name: 'Save changes' }).click();
		await expect(page.getByTestId('config-save-success')).toContainText('Saved', {
			timeout: 15_000
		});

		await page.goto(`/admin/audit?targetId=${PLATFORM_CONFIG_TARGET_ID}&action=config.change`);
		const rows = page.getByTestId('audit-log-entry');
		await expect(rows.first()).toBeVisible();
		for (const cell of await rows.locator('td[title]').all()) {
			await expect(cell).toHaveAttribute('title', PLATFORM_CONFIG_TARGET_ID);
		}

		const csv = await page.request.get(
			`/admin/api/audit/export?targetType=platform_config&targetId=${PLATFORM_CONFIG_TARGET_ID}&action=moderation.unpublish`
		);
		expect(csv.ok(), await csv.text()).toBeTruthy();
		expect((await csv.text()).trim().split('\n')).toHaveLength(1);

		await page.goto('/admin/audit?from=2026-02-31');
		await expect(page.getByText('Enter a valid start date.')).toBeVisible();
	});

	test('load older entries keeps the first page visible', async ({ page }) => {
		await signInAdminViaLoginForm(page, { returnTo: '/admin/config' });
		const trialField = page
			.getByTestId('config-field-listing-billing.trial_period_days')
			.getByRole('textbox');
		for (const days of [17, 19]) {
			await trialField.fill(String(days));
			await page.getByRole('button', { name: 'Save changes' }).click();
			await expect(page.getByTestId('config-save-success')).toContainText('Saved', {
				timeout: 15_000
			});
		}

		await page.goto(
			`/admin/audit?targetType=platform_config&targetId=${PLATFORM_CONFIG_TARGET_ID}&limit=1`
		);

		const firstEntry = page.getByTestId('audit-log-entry').first();
		const firstEntryId = await firstEntry.getAttribute('data-audit-id');
		expect(firstEntryId).toBeTruthy();
		await expect(page.getByTestId('audit-log-entry')).toHaveCount(1);

		await page.getByTestId('audit-log-load-more').click();
		await expect(page.getByTestId('audit-log-entry')).toHaveCount(2);
		await expect(page.locator(`[data-audit-id="${firstEntryId}"]`)).toBeVisible();
	});

	test('audit log page has no critical or serious axe violations', async ({ page }) => {
		await signInAdminViaLoginForm(page, {
			returnTo: `/admin/audit?targetType=provider_profile&targetId=${SEED_CORE_PRIMARY_PROFILE_ID}`
		});

		await page.goto(
			`/admin/audit?targetType=provider_profile&targetId=${SEED_CORE_PRIMARY_PROFILE_ID}`
		);
		await assertPrimaryListingLive(page.request);
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
			.analyze();
		const serious = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		expect(serious).toEqual([]);
	});
});
