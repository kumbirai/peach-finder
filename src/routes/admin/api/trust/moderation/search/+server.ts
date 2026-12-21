import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/server/db';
import { searchAccounts } from '$lib/server/modules/identity-and-access';
import { getOwnedProfileIdDb } from '$lib/server/modules/provider-profile';
import type { Role } from '$lib/server/shared/auth-context';
import { success } from '$lib/server/shared/api';

export const _requiredRole: Role = 'admin';

export const GET: RequestHandler = async ({ url }) => {
	const query = (url.searchParams.get('q') ?? '').trim();
	const target = url.searchParams.get('target');
	if (
		query.length < 2 ||
		query.length > 100 ||
		!['user', 'provider_profile'].includes(target ?? '')
	) {
		return json(success({ results: [] }));
	}

	const db = getDb();
	const accounts = await searchAccounts(db, query);
	const results = await Promise.all(
		accounts.map(async (account) => ({
			id:
				target === 'provider_profile'
					? await getOwnedProfileIdDb(db, account.userId)
					: account.userId,
			displayName: account.displayName,
			email: account.email
		}))
	);
	return json(success({ results: results.filter((result) => result.id !== null) }));
};
