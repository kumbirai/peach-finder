import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { listProviderInbox, listSeekerThreads } from '$lib/server/modules/direct-messaging';
import { resolveCapabilities } from '$lib/server/modules/identity-and-access';

export const _requiredRole: Role = 'anonymous';

export async function load({ locals }) {
	if (!locals.auth.userId || locals.auth.role === 'anonymous') {
		return { threads: [], practiceThreads: [], signedIn: false, isProvider: false };
	}

	const db = getDb();
	const { isProvider } = await resolveCapabilities(db, locals.auth.userId);
	const [threads, practiceThreads] = await Promise.all([
		listSeekerThreads(db, locals.auth.userId),
		isProvider ? listProviderInbox(db, locals.auth.userId) : Promise.resolve([])
	]);

	return {
		threads: threads.map((t) => ({ ...t, lastActivityAt: t.lastActivityAt.toISOString() })),
		practiceThreads: practiceThreads.map((t) => ({
			...t,
			lastActivityAt: t.lastActivityAt.toISOString()
		})),
		isProvider,
		signedIn: true
	};
}
