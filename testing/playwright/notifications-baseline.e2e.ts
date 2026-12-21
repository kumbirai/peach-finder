import { expect, test } from './e2e-fixtures';
import { SEED_CORE_PRIMARY_PROFILE_ID } from '../../scripts/seed-core';
import { registerAndVerifySeeker } from './seeker-session';
import { fileProfileReportViaUi } from './trust-ui';

test.describe('US-NOTIF-01 baseline notification dispatch (live stack)', () => {
	test('TC-NOTIF-01a-live: report receipt creates an in-app notification', async ({ page }) => {
		const email = `e2e-notif-${Date.now()}@example.com`;
		await registerAndVerifySeeker(page, page.request, email, 'password123', 'Notif Seeker');

		await fileProfileReportViaUi(page, SEED_CORE_PRIMARY_PROFILE_ID, 'spam_scam');

		await expect
			.poll(
				async () => {
					const dispatchRes = await page.request.post('/api/dev/notification-dispatch');
					if (!dispatchRes.ok()) return false;
					const notifRes = await page.request.get('/api/notifications/in-app');
					if (!notifRes.ok()) return false;
					const notifBody = (await notifRes.json()) as {
						data: Array<{ category: string; title: string }>;
					};
					return notifBody.data.some((n) => n.category === 'report_receipt');
				},
				{ timeout: 20_000 }
			)
			.toBe(true);
	});
});
