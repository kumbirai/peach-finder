import { expect, test } from './e2e-fixtures';
import { SEED_CORE_PRIMARY_PROFILE_ID } from '../../scripts/seed-core';
import { openThreadWithProvider } from './messaging-ui';
import { registerAndVerifySeeker } from './seeker-session';

test.describe('LLD §2.5 one thread per pair under concurrency', () => {
	test('parallel first sends reuse a single thread id', async ({ browser }) => {
		test.setTimeout(90_000);
		const email = `one-thread-${Date.now()}@example.com`;
		const context = await browser.newContext();
		const pageA = await context.newPage();
		const pageB = await context.newPage();

		await registerAndVerifySeeker(pageA, pageA.request, email, 'password123', 'One Thread Seeker');
		await pageB.context().addCookies((await pageA.context().storageState()).cookies);

		const [threadA, threadB] = await Promise.all([
			openThreadWithProvider(pageA, SEED_CORE_PRIMARY_PROFILE_ID, 'Concurrent first message A'),
			openThreadWithProvider(pageB, SEED_CORE_PRIMARY_PROFILE_ID, 'Concurrent first message B')
		]);
		expect(threadA).toBe(threadB);

		const listed = await pageA.request.get('/api/messaging/threads');
		expect(listed.ok()).toBeTruthy();
		const listedBody = (await listed.json()) as { data: { threads: Array<{ threadId: string }> } };
		expect(listedBody.data.threads.map((thread) => thread.threadId)).toEqual([threadA]);

		await context.close();
	});
});
