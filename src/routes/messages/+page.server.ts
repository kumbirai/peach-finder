import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { listProviderInbox, listSeekerThreads } from '$lib/server/modules/direct-messaging';
import { resolveCapabilities } from '$lib/server/modules/identity-and-access';

export const _requiredRole: Role = 'anonymous';

export async function load({ locals, url }) {
	if (!locals.auth.userId || locals.auth.role === 'anonymous') {
		return { threads: [], practiceThreads: [], signedIn: false, isProvider: false };
	}

	const db = getDb();
	const { isProvider } = await resolveCapabilities(db, locals.auth.userId);
	const requestedPage = Number(url.searchParams.get('page') ?? '1');
	const practicePage =
		Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 10_000
			? requestedPage
			: 1;
	const practiceSearch = (url.searchParams.get('search') ?? '').trim().slice(0, 100);
	const unreadOnly = url.searchParams.get('filter') === 'unread';
	const [threads, practiceThreads] = await Promise.all([
		listSeekerThreads(db, locals.auth.userId),
		isProvider
			? listProviderInbox(db, locals.auth.userId, {
					limit: 31,
					offset: (practicePage - 1) * 30,
					unreadOnly,
					search: practiceSearch
				})
			: Promise.resolve([])
	]);

	return {
		threads: threads.map((t) => ({ ...t, lastActivityAt: t.lastActivityAt.toISOString() })),
		practiceThreads: practiceThreads.slice(0, 30).map((t) => ({
			...t,
			lastActivityAt: t.lastActivityAt.toISOString()
		})),
		isProvider,
		practicePage,
		practiceHasMore: practiceThreads.length > 30,
		practiceSearch,
		unreadOnly,
		signedIn: true
	};
}
