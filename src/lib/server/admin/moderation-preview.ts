import type { ModerationActionKind } from '$lib/admin/moderation-copy';
import type { Database } from '$lib/server/db';
import { getAccountSummary } from '$lib/server/modules/identity-and-access';
import { getSubscription } from '$lib/server/modules/listing-billing';
import { getPhotoOwner } from '$lib/server/modules/media-processing';
import { getOwnedProfileIdDb, getProfileOwnerIdDb } from '$lib/server/modules/provider-profile';
import { getReviewReportContext } from '$lib/server/modules/provider-reviews';
import { getAccountTrustSummary } from '$lib/server/modules/trust-and-safety';
import { asId, type ProviderProfileId, type UserId } from '$lib/server/shared/ids';

export type ModerationPreview = {
	displayName: string;
	email: string | null;
	roleLabel: string;
	listingLabel: string | null;
	openReportsCount: number;
	subject: string;
};

function roleLabel(summary: { isAdmin: boolean; isProvider: boolean }): string {
	if (summary.isAdmin) return 'Administrator';
	if (summary.isProvider) return 'Provider';
	return 'Seeker';
}

async function previewUser(
	db: Database,
	userId: UserId,
	subject: string
): Promise<ModerationPreview | null> {
	const summary = await getAccountSummary(db, userId);
	if (!summary) return null;
	const profileId = summary.isProvider ? await getOwnedProfileIdDb(db, userId) : null;
	const [trust, billing] = await Promise.all([
		getAccountTrustSummary(db, userId, profileId),
		profileId ? getSubscription(db, profileId) : Promise.resolve(null)
	]);
	return {
		displayName: summary.displayName,
		email: summary.email,
		roleLabel: roleLabel(summary),
		listingLabel: billing?.listingLabel ?? (profileId ? 'No listing' : null),
		openReportsCount: trust.openReportsCount,
		subject
	};
}

/** Who a moderation ID belongs to, before the action is recorded. */
export async function loadModerationPreview(
	db: Database,
	action: ModerationActionKind,
	targetId: string
): Promise<ModerationPreview | null> {
	if (action === 'suspend' || action === 'reinstate') {
		return previewUser(db, asId<'UserId'>(targetId), 'Account');
	}
	if (action === 'unpublish' || action === 'revoke_badge') {
		const ownerId = await getProfileOwnerIdDb(db, asId<'ProviderProfileId'>(targetId));
		if (!ownerId) return null;
		return previewUser(db, ownerId, 'Profile');
	}
	if (action === 'remove_photo') {
		const ownerId = await getPhotoOwner(db, asId<'PhotoId'>(targetId));
		if (!ownerId) return null;
		return previewUser(db, ownerId, 'Photo');
	}
	const review = await getReviewReportContext(db, asId<'ReviewId'>(targetId));
	if (!review) return null;
	const ownerId = await getProfileOwnerIdDb(db, review.providerProfileId as ProviderProfileId);
	if (!ownerId) return null;
	return previewUser(db, ownerId, 'Review');
}
