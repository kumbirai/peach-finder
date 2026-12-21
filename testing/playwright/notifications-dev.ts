import { expect, type APIRequestContext } from '@playwright/test';

export async function dispatchNotifications(request: APIRequestContext): Promise<void> {
	for (let attempt = 0; attempt < 12; attempt++) {
		const dispatchRes = await request.post('/api/dev/notification-dispatch');
		if (!dispatchRes.ok()) {
			await new Promise((resolve) => setTimeout(resolve, 500));
			continue;
		}
		const body = (await dispatchRes.json()) as { data: { handled: number } };
		if (body.data.handled === 0) break;
	}
}

export async function flushNotificationBatches(request: APIRequestContext): Promise<void> {
	const flushRes = await request.post('/api/dev/notification-batch-flush', { data: {} });
	expect(flushRes.ok()).toBeTruthy();
}

type InAppRow = { id: string; category: string; deepLinkPath: string };

/** Marks in-app notifications read via API (setup/teardown only, not user journeys). */
export async function markInAppNotificationsRead(
	request: APIRequestContext,
	filter?: (row: InAppRow) => boolean
): Promise<void> {
	const listRes = await request.get('/api/notifications/in-app?limit=50');
	if (!listRes.ok()) return;
	const listBody = (await listRes.json()) as { data: InAppRow[] };
	const ids = listBody.data.filter(filter ?? (() => true)).map((row) => row.id);
	if (ids.length === 0) return;
	const readRes = await request.post('/api/notifications/in-app/read', { data: { ids } });
	expect(readRes.ok()).toBeTruthy();
}

export async function clearUnreadNewMessageNotifications(
	request: APIRequestContext,
	threadId?: string
): Promise<void> {
	await markInAppNotificationsRead(
		request,
		(row) =>
			row.category === 'new_message' && (!threadId || row.deepLinkPath === `/messages/${threadId}`)
	);
}
