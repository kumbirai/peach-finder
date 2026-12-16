import { error, fail, type Actions } from '@sveltejs/kit';
import { getDb } from '$lib/server/db';
import {
	getProfileOwnerIdDb,
	getPublicProfile,
	parseProviderProfileId
} from '$lib/server/modules/provider-profile';
import { blockUser } from '$lib/server/modules/trust-and-safety';
import { useCaseErrorToHttp } from '$lib/server/shared/api';
import type { AuthContext, Role } from '$lib/server/shared/auth-context';

export const _requiredRole: Role = 'seeker';

async function loadTarget(id: string | undefined, viewer: AuthContext) {
	if (!id) error(404, 'Profile not found');
	const parsed = parseProviderProfileId(id);
	if (!parsed.ok) error(404, 'Profile not found');

	const db = getDb();
	const [profile, ownerId] = await Promise.all([
		getPublicProfile(db, parsed.value, viewer),
		getProfileOwnerIdDb(db, parsed.value)
	]);
	if (!profile.ok || !ownerId) error(404, 'Profile not found');
	if (ownerId === viewer.userId) error(400, 'You cannot block your own profile.');

	return {
		ownerId,
		displayName: profile.value.displayName,
		profilePath: `/provider/${parsed.value}`
	};
}

export async function load({ params, locals }) {
	const { displayName, profilePath } = await loadTarget(params.id, locals.auth);
	return { displayName, profilePath };
}

export const actions: Actions = {
	default: async ({ params, locals }) => {
		const target = await loadTarget(params.id, locals.auth);
		const result = await blockUser(getDb(), {
			blockerId: locals.auth.userId!,
			blockedId: target.ownerId,
			correlationId: locals.correlationId,
			now: new Date()
		});

		if (!result.ok) {
			const { status } = useCaseErrorToHttp(result.error);
			return fail(status, { message: 'Could not block this person. Try again.' });
		}

		return { blocked: true as const };
	}
};
