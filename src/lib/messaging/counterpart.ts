import { formatOnlineStatus, formatResponseTime } from '$lib/profile-display';
import type { PublicProfile } from '$lib/types/profile';

/** Who a conversation is with, as shown in thread and compose headers (M-17, M-19, M-20). */
export type CounterpartSummary = {
	name: string;
	profileHref: string | null;
	photoUrl: string | null;
	/** The person's availability or usual reply time — never transport jargon (M-17). */
	statusLabel: string | null;
	availableNow: boolean;
	areaName: string | null;
	priceFromCents: number | null;
};

export function providerCounterpart(profile: PublicProfile): CounterpartSummary {
	const availableNow = profile.availability.state === 'available';
	const primaryPhoto = profile.photos.find((photo) => photo.isPrimary) ?? profile.photos[0];
	return {
		name: profile.displayName,
		profileHref: `/provider/${profile.id}`,
		photoUrl: primaryPhoto?.url ?? null,
		statusLabel: availableNow
			? 'Available now'
			: (formatResponseTime(profile.responseTime) ?? formatOnlineStatus(profile.onlineStatus)),
		availableNow,
		areaName: profile.area?.name ?? null,
		priceFromCents:
			profile.services.length > 0
				? Math.min(...profile.services.map((service) => service.priceCents))
				: null
	};
}

/** Seekers have no public profile, so the provider sees just their name. */
export function seekerCounterpart(name: string): CounterpartSummary {
	return {
		name,
		profileHref: null,
		photoUrl: null,
		statusLabel: null,
		availableNow: false,
		areaName: null,
		priceFromCents: null
	};
}
