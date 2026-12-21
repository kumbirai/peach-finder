import type { Role } from '$lib/server/shared/auth-context';
import { error } from '@sveltejs/kit';
import { getDb } from '$lib/server/db';
import { resolveProfileActionHrefs } from '$lib/server/modules/identity-and-access';
import { canSeekerMessageProvider } from '$lib/server/modules/direct-messaging';
import {
	buildShareMetadata,
	getPublicProfile,
	getProfileOwnerIdDb,
	loadPrimarySharePhotoUrl,
	parseProviderProfileId
} from '$lib/server/modules/provider-profile';
import { captureView, deriveViewerKey, ANON_COOKIE } from '$lib/server/modules/provider-analytics';
import { publicAppOrigin } from '$lib/server/env';
import { startMessageJourney } from '$lib/server/shared/journey-metrics';
import { getReviewEligibility } from '$lib/server/modules/provider-reviews';

export const _requiredRole: Role = 'anonymous';

export async function load({ params, locals, cookies }) {
	const db = getDb();
	const parsed = parseProviderProfileId(params.id);
	if (!parsed.ok) error(404, 'Profile not found');
	const result = await getPublicProfile(db, parsed.value, locals.auth);
	if (!result.ok) error(404, 'Profile not found');

	const ownerId = await getProfileOwnerIdDb(db, parsed.value);
	const isOwnerView = ownerId != null && locals.auth.userId === ownerId;
	if (!isOwnerView) {
		startMessageJourney(cookies, new Date());
		const viewerKey = deriveViewerKey(locals.auth, cookies.get(ANON_COOKIE), new Date());
		void captureView(db, parsed.value, viewerKey);
	}

	const profilePath = `/provider/${params.id}`;
	const origin = publicAppOrigin();
	const sharePhotoUrl = await loadPrimarySharePhotoUrl(db, parsed.value);
	const og = buildShareMetadata(
		result.value.displayName,
		result.value.intro,
		sharePhotoUrl,
		origin
	);

	let showMessage = true;
	let reviewEligibility: { eligible: boolean; reason: string | null } | null = null;
	if (locals.auth.userId && locals.auth.hasRole('seeker')) {
		const [canMessage, eligibility] = await Promise.all([
			canSeekerMessageProvider(db, locals.auth.userId, parsed.value),
			getReviewEligibility(db, locals.auth.userId, parsed.value, new Date())
		]);
		showMessage = canMessage;
		reviewEligibility = { eligible: eligibility.eligible, reason: eligibility.reason ?? null };
	}

	const canonical = new URL(profilePath, origin).href;
	const rating =
		result.value.rating && 'average' in result.value.rating
			? {
					average: result.value.rating.average,
					count: result.value.rating.count
				}
			: { average: null, count: 0 };

	return {
		profile: result.value,
		providerProfileId: params.id,
		shareUrl: canonical,
		actions: resolveProfileActionHrefs(params.id, profilePath, locals.auth, origin),
		showMessage,
		reviewEligibility,
		viewerIsAnonymous: locals.auth.userId == null,
		og,
		canonical,
		structuredData: {
			canonicalUrl: canonical,
			displayName: result.value.displayName,
			description: og.description,
			imageUrl: og.image,
			areaName: result.value.area?.name ?? null,
			ratingAverage: rating.average,
			ratingCount: rating.count
		}
	};
}
