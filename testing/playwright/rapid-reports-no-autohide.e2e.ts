import { expect, test } from './e2e-fixtures';
import { SEED_CORE_PRIMARY_PROFILE_ID } from '../../scripts/seed-core';
import { assertPrimaryListingLive } from './live-backend-assert';
import { registerAndVerifySeeker } from './seeker-session';
import { fileProfileReportViaUi } from './trust-ui';
import type { ReportReasonValue } from '../../src/lib/safety/report-flow';

const REASONS: ReportReasonValue[] = [
	'safety_concern',
	'fake_profile_photos',
	'harassment',
	'spam_scam',
	'other'
];

test.describe('LLD §2.7 rapid reports do not auto-hide', () => {
	test('a burst of profile reports leaves the listing live until admin act', async ({ page }) => {
		test.setTimeout(90_000);
		const email = `burst-report-${Date.now()}@example.com`;
		await registerAndVerifySeeker(page, page.request, email, 'password123', 'Burst Report Seeker');

		const before = await page.request.get(`/api/provider/profile/${SEED_CORE_PRIMARY_PROFILE_ID}`);
		expect(before.ok()).toBeTruthy();
		const beforeBody = (await before.json()) as {
			data: { displayName: string; badges: { identityVerified: boolean } };
		};

		for (const reason of REASONS) {
			await fileProfileReportViaUi(
				page,
				SEED_CORE_PRIMARY_PROFILE_ID,
				reason,
				reason === 'other' ? 'Burst coverage gap' : undefined
			);
		}

		const after = await page.request.get(`/api/provider/profile/${SEED_CORE_PRIMARY_PROFILE_ID}`);
		expect(after.ok()).toBeTruthy();
		const afterBody = (await after.json()) as {
			data: { displayName: string; badges: { identityVerified: boolean } };
		};
		expect(afterBody.data.displayName).toBe(beforeBody.data.displayName);
		expect(afterBody.data.badges.identityVerified).toBe(beforeBody.data.badges.identityVerified);
		await assertPrimaryListingLive(page.request);
	});
});
