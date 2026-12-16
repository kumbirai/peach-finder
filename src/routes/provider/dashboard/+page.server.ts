import { fail, redirect, type Actions } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { listProviderInbox } from '$lib/server/modules/direct-messaging';
import {
	getOwnedProfileDashboard,
	linkMatchedServiceTag,
	loadOwnerProfile,
	publishProfileForOwner,
	unpublishProfileForOwnerDb
} from '$lib/server/modules/provider-profile';
import {
	clearAvailabilityForOwner,
	getAvailabilityTransparencyForOwner,
	setAvailabilityForOwner
} from '$lib/server/modules/provider-availability';
import {
	findUnreadInAppNotificationByCategory,
	markAvailabilityRenewalReadForOwner
} from '$lib/server/modules/user-notifications';
import { getOwnVerificationStatus } from '$lib/server/modules/trust-and-safety';
import { getBillingStatusForOwner } from '$lib/server/modules/listing-billing';
import { getDashboardForOwner, parseDashboardRange } from '$lib/server/modules/provider-analytics';
import { getConfig } from '$lib/server/modules/platform-configuration';

type AvailabilityView = {
	state: 'not_available' | 'available' | 'expiry_warned';
	expiresAt: string | null;
};

/**
 * The "expires soon" prompt reflects the current availability window only: it appears inside the
 * configured reminder lead before expiry and never from a reminder left over from an earlier
 * window (H-04).
 */
function renewalPromptFor(availability: AvailabilityView, now: Date): { expiresAt: string } | null {
	if (availability.state === 'not_available' || !availability.expiresAt) return null;
	const expiresAtMs = new Date(availability.expiresAt).getTime();
	const leadMs = getConfig('provider-availability.reminder_lead_minutes') * 60_000;
	if (now.getTime() < expiresAtMs - leadMs || now.getTime() >= expiresAtMs) return null;
	return { expiresAt: availability.expiresAt };
}

export const _requiredRole: Role = 'provider';

export async function load({ locals, url }) {
	const db = getDb();
	const rangeDays = parseDashboardRange(url.searchParams.get('range'));
	const ownerProfile = await loadOwnerProfile(db, locals.auth.userId!);
	if (!ownerProfile) {
		return {
			profile: null,
			inbox: [],
			analytics: null,
			publishState: null,
			unpublishConfirm: false,
			availability: {
				state: 'not_available' as const,
				setAt: null,
				expiresAt: null,
				expiresInSeconds: null
			},
			activeThisWeek: null,
			renewalPrompt: null,
			untaggedServiceTagIds: [],
			verification: null,
			billing: null,
			billingState: null,
			trialEndingNotification: null
		};
	}

	const dashboard = await getOwnedProfileDashboard(db, locals.auth.userId!);
	if (!dashboard) {
		return {
			profile: null,
			inbox: [],
			analytics: null,
			publishState: ownerProfile.publishState,
			unpublishConfirm: false,
			availability: {
				state: 'not_available' as const,
				setAt: null,
				expiresAt: null,
				expiresInSeconds: null
			},
			activeThisWeek: null,
			renewalPrompt: null,
			untaggedServiceTagIds: [],
			verification: null,
			billing: null,
			billingState: null,
			trialEndingNotification: null
		};
	}

	const userId = locals.auth.userId!;
	const [inbox, transparencyResult, trialEndingNotification, verification, billing, analytics] =
		await Promise.all([
			listProviderInbox(db, userId),
			getAvailabilityTransparencyForOwner(db, userId, new Date()),
			findUnreadInAppNotificationByCategory(db, userId, 'billing_trial_ending'),
			getOwnVerificationStatus(db, dashboard.profileId),
			getBillingStatusForOwner(db, userId),
			getDashboardForOwner(db, userId, rangeDays)
		]);

	const availability =
		transparencyResult.ok && ownerProfile.publishState === 'published'
			? transparencyResult.value.availability
			: {
					state: 'not_available' as const,
					setAt: null,
					expiresAt: null,
					expiresInSeconds: null
				};

	const activeThisWeek =
		transparencyResult.ok && ownerProfile.publishState === 'published'
			? transparencyResult.value.activeThisWeek
			: null;

	const renewalPrompt = renewalPromptFor(availability, new Date());

	return {
		profile: dashboard,
		publishState: ownerProfile.publishState,
		unpublishConfirm: url.searchParams.get('unpublishConfirm') === '1',
		inbox: inbox.map((t) => ({
			...t,
			lastActivityAt: t.lastActivityAt.toISOString()
		})),
		availability,
		activeThisWeek,
		renewalPrompt,
		untaggedServiceTagIds: ownerProfile.services.flatMap((service) =>
			service.missingSearchTag && service.matchedTagId ? [service.matchedTagId] : []
		),
		trialEndingNotification,
		verification,
		billing: billing?.dashboard ?? null,
		billingState: billing?.state ?? null,
		analytics,
		rangeDays
	};
}

export const actions: Actions = {
	linkServiceTag: async ({ request, locals }) => {
		const result = await linkMatchedServiceTag(
			getDb(),
			locals.auth.userId!,
			String((await request.formData()).get('tagId') ?? ''),
			crypto.randomUUID(),
			new Date()
		);
		if (!result.ok) return fail(422, { message: 'That tag does not match one of your services.' });
		return { message: 'Tag added. Seekers can now find you for this service.' };
	},

	unpublish: async ({ locals }) => {
		const db = getDb();
		const profileId = await unpublishProfileForOwnerDb(
			db,
			locals.auth.userId!,
			'owner',
			crypto.randomUUID(),
			new Date()
		);
		if (!profileId) {
			return fail(404, { message: 'We could not find your profile.' });
		}
		redirect(303, '/provider/dashboard');
	},

	republish: async ({ locals }) => {
		const db = getDb();
		const result = await publishProfileForOwner(
			db,
			locals.auth.userId!,
			crypto.randomUUID(),
			new Date()
		);
		if (!result.ok) {
			if (result.error.kind === 'validation_failed') {
				return fail(422, { issues: result.error.issues });
			}
			return fail(400, { message: 'Could not republish your profile.' });
		}
		redirect(303, '/provider/dashboard');
	},

	toggleAvailability: async ({ locals }) => {
		const db = getDb();
		const now = new Date();
		const correlationId = crypto.randomUUID();
		const current = await getAvailabilityTransparencyForOwner(db, locals.auth.userId!, now);
		if (!current.ok) {
			return fail(404, { message: 'We could not find your profile.' });
		}

		const result =
			current.value.availability.state === 'not_available'
				? await setAvailabilityForOwner(db, locals.auth.userId!, correlationId, now)
				: await clearAvailabilityForOwner(db, locals.auth.userId!, correlationId, now);

		if (!result.ok) {
			return fail(400, { message: 'Could not update your availability.' });
		}
		await markAvailabilityRenewalReadForOwner(db, locals.auth.userId!, now);

		const refreshed = await getAvailabilityTransparencyForOwner(db, locals.auth.userId!, now);
		if (!refreshed.ok) {
			return { availability: result.value };
		}

		return {
			availability: refreshed.value.availability,
			activeThisWeek: refreshed.value.activeThisWeek
		};
	},

	renewAvailability: async ({ locals }) => {
		const db = getDb();
		const now = new Date();
		const correlationId = crypto.randomUUID();

		const result = await setAvailabilityForOwner(db, locals.auth.userId!, correlationId, now);
		if (!result.ok) {
			return fail(400, { message: 'Could not renew your availability.' });
		}

		await markAvailabilityRenewalReadForOwner(db, locals.auth.userId!, now);

		const refreshed = await getAvailabilityTransparencyForOwner(db, locals.auth.userId!, now);
		if (!refreshed.ok) {
			return { availability: result.value, renewalPrompt: null };
		}

		return {
			availability: refreshed.value.availability,
			activeThisWeek: refreshed.value.activeThisWeek,
			renewalPrompt: null
		};
	}
};
