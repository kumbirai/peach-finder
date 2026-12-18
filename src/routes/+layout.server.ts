import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { publicAppOrigin } from '$lib/server/env';
import { DEFAULT_SITE_DESCRIPTION, SITE_NAME } from '$lib/seo/site';
import { resolveCapabilities } from '$lib/server/modules/identity-and-access';
import {
	countTotalUnreadForProviderOwner,
	countTotalUnreadForSeeker
} from '$lib/server/modules/direct-messaging';
import { listAreaSlugsWithPublicListings } from '$lib/server/modules/discovery-search';
import { listActiveSearchAreas } from '$lib/server/modules/platform-configuration';

export const _requiredRole: Role = 'anonymous';

export async function load({ locals }) {
	const signedIn = locals.auth.role !== 'anonymous';
	let capabilities = null;
	let unreadCounts = { seekerMessages: 0, providerInbox: 0 };

	if (signedIn && locals.auth.userId) {
		const db = getDb();
		capabilities = await resolveCapabilities(db, locals.auth.userId);
		const [seekerMessages, providerInbox] = await Promise.all([
			countTotalUnreadForSeeker(db, locals.auth.userId),
			capabilities.isProvider
				? countTotalUnreadForProviderOwner(db, locals.auth.userId)
				: Promise.resolve(0)
		]);
		unreadCounts = { seekerMessages, providerInbox };
	}

	const origin = publicAppOrigin();
	const db = getDb();
	const [listingSlugs, searchAreas] = await Promise.all([
		listAreaSlugsWithPublicListings(db),
		listActiveSearchAreas(db)
	]);
	const nameBySlug = new Map(searchAreas.map((a) => [a.slug, a.name]));
	const browseAreas = listingSlugs
		.map((row) => ({
			slug: row.slug,
			name: nameBySlug.get(row.slug) ?? row.slug
		}))
		.sort((a, b) => a.name.localeCompare(b.name));

	return {
		signedIn,
		capabilities,
		activeRole: locals.auth.role,
		unreadCounts,
		seo: {
			origin,
			siteName: SITE_NAME,
			description: DEFAULT_SITE_DESCRIPTION
		},
		browseAreas
	};
}
