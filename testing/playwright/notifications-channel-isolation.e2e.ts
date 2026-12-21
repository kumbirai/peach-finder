import { expect, test } from './e2e-fixtures';
import { SEED_CORE_PRIMARY_PROFILE_ID } from '../../scripts/seed-core';
import { registerAndVerifySeeker } from './seeker-session';
import { dispatchNotifications } from './notifications-dev';
import { fileProfileReportViaUi } from './trust-ui';

test.describe('LLD §2.11 channel failure isolation', () => {
	test('filing a report still succeeds and lands in-app when email is forced to fail', async ({
		page
	}) => {
		test.setTimeout(90_000);
		const email = `channel-iso-${Date.now()}@example.com`;
		await registerAndVerifySeeker(page, page.request, email, 'password123', 'Channel Iso');

		const arm = await page.request.post('/api/dev/notification-fail-next-email');
		expect(arm.ok()).toBeTruthy();

		await fileProfileReportViaUi(page, SEED_CORE_PRIMARY_PROFILE_ID, 'spam_scam');

		await dispatchNotifications(page.request);

		const list = await page.request.get('/api/notifications/in-app?limit=20');
		expect(list.ok()).toBeTruthy();
		const listBody = (await list.json()) as { data: Array<{ category: string }> };
		expect(listBody.data.some((row) => row.category === 'report_receipt')).toBe(true);
	});
});
