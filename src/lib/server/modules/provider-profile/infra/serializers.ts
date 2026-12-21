import type { AuthContext } from '../../../shared/auth-context';
import { effectiveAvailabilityState } from '../../../shared/availability-window';
import type { ProviderProfileId } from '../../../shared/ids';
import { toRatingDisplay, type PublicReviewDto } from '../../provider-reviews';

export type PublicService = {
	id: string;
	name: string;
	description: string | null;
	durationMinutes: number;
	priceCents: number;
};

export type PublicProfile = {
	id: ProviderProfileId;
	displayName: string;
	intro: string;
	area: { name: string; slug: string } | null;
	services: PublicService[];
	tags: Array<{ id: string; name: string }>;
	languages: Array<{ code: string; name: string }>;
	photos: Array<{ id: string; url: string; isPrimary: boolean }>;
	badges: { identityVerified: boolean; activeThisWeek: boolean };
	rating: { average: number; count: number } | { state: 'new' };
	responseTime: string | null;
	onlineStatus: string | null;
	availability: {
		state: 'available' | 'not_available';
		setAt: string | null;
		expiresAt?: string | null;
	};
	phone?: string;
	phoneVisibleTo?: 'all_visitors' | 'signed_in_seekers';
	reviews: PublicReviewDto[];
	reviewsNextCursor?: string | null;
};

export type ProfileViewRow = {
	id: ProviderProfileId;
	ownerId: string;
	intro: string | null;
	phoneVisible: boolean;
	publishState: string;
	displayName: string;
	areaName: string | null;
	areaSlug: string | null;
	services: PublicService[];
	tags: Array<{ id: string; name: string }>;
	languages: Array<{ code: string; name: string }>;
	photos: Array<{ id: string; url: string; isPrimary: boolean }>;
	badges: { identityVerified: boolean; activeThisWeek: boolean };
	ratingAverage: string | null;
	ratingCount: number;
	responseTime: string | null;
	onlineStatus: string | null;
	availabilityState: string;
	availabilitySetAt: Date | null;
	phone: string | null;
};

export type EnrichedProfileView = ProfileViewRow & {
	displayName: string;
	phone: string | null;
	reviews: PublicReviewDto[];
	reviewsNextCursor?: string | null;
};

export function toPublicProfile(
	view: EnrichedProfileView,
	viewer: AuthContext,
	availabilityExpiryMinutes: number,
	now: Date = new Date()
): PublicProfile {
	const includePhone = view.phone !== null && (view.phoneVisible || viewer.role !== 'anonymous');

	const rating = toRatingDisplay(view.ratingAverage, view.ratingCount);
	const availabilityState = effectiveAvailabilityState(
		view.availabilityState === 'available' ? 'available' : 'not_available',
		view.availabilitySetAt,
		now,
		availabilityExpiryMinutes
	);

	return {
		id: view.id,
		displayName: view.displayName,
		intro: view.intro ?? '',
		area: view.areaName && view.areaSlug ? { name: view.areaName, slug: view.areaSlug } : null,
		services: view.services,
		tags: view.tags,
		languages: view.languages,
		photos: view.photos,
		badges: view.badges,
		rating,
		responseTime: view.responseTime,
		onlineStatus: view.onlineStatus,
		availability: {
			state: availabilityState,
			setAt:
				availabilityState === 'available' ? (view.availabilitySetAt?.toISOString() ?? null) : null,
			...(availabilityState === 'available' && view.availabilitySetAt
				? {
						expiresAt: new Date(
							view.availabilitySetAt.getTime() + availabilityExpiryMinutes * 60_000
						).toISOString()
					}
				: {})
		},
		...(includePhone
			? {
					phone: view.phone!,
					phoneVisibleTo: view.phoneVisible ? 'all_visitors' : 'signed_in_seekers'
				}
			: {}),
		reviews: view.reviews,
		...(view.reviewsNextCursor ? { reviewsNextCursor: view.reviewsNextCursor } : {})
	};
}
