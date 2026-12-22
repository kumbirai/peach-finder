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
import {
	getBillingStatusForOwner,
	trialEndingDashboardNotification
} from '$lib/server/modules/listing-billing';
import { parseDashboardRange } from '$lib/server/modules/provider-analytics';
import { getConfig } from '$lib/server/modules/platform-configuration';
import { renewalPromptFor } from './renewal-prompt';
import { log } from '$lib/server/shared/logger';

export const _requiredRole: Role = 'provider';

const DASHBOARD_INBOX_LIMIT = 30;

export async function load({ locals, url }) {
	const db = getDb();
	const rangeDays = parseDashboardRange(url.searchParams.get('range'));
	const [ownerProfile, dashboard] = await Promise.all([
		loadOwnerProfile(db, locals.auth.userId!),
		getOwnedProfileDashboard(db, locals.auth.userId!)
	]);
	if (!ownerProfile) {
		return {
			profile: null,
			inbox: [],
			inboxHasMore: false,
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

	if (!dashboard) {
		return {
			profile: null,
			inbox: [],
			inboxHasMore: false,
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
	const [inbox, transparencyResult, trialEndingNotification, verification, billing] =
		await Promise.all([
			// One extra row tells the summary whether more threads exist beyond this page.
			listProviderInbox(db, userId, { limit: DASHBOARD_INBOX_LIMIT + 1 }),
			getAvailabilityTransparencyForOwner(db, userId, new Date()),
			findUnreadInAppNotificationByCategory(db, userId, 'billing_trial_ending'),
			getOwnVerificationStatus(db, dashboard.profileId),
			getBillingStatusForOwner(db, userId)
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

	const renewalPrompt = renewalPromptFor(
		availability,
		new Date(),
		getConfig('provider-availability.reminder_lead_minutes')
	);

	return {
		profile: dashboard,
		publishState: ownerProfile.publishState,
		unpublishConfirm: url.searchParams.get('unpublishConfirm') === '1',
		inbox: inbox.slice(0, DASHBOARD_INBOX_LIMIT).map((t) => ({
			...t,
			lastActivityAt: t.lastActivityAt.toISOString()
		})),
		inboxHasMore: inbox.length > DASHBOARD_INBOX_LIMIT,
		availability,
		activeThisWeek,
		renewalPrompt,
		untaggedServiceTagIds: ownerProfile.services.flatMap((service) =>
			service.missingSearchTag && service.matchedTagId ? [service.matchedTagId] : []
		),
		trialEndingNotification: trialEndingDashboardNotification(
			billing?.state ?? null,
			billing?.dashboard?.trialEndsAt ?? null,
			trialEndingNotification,
			new Date()
		),
		verification,
		billing: billing?.dashboard ?? null,
		billingState: billing?.state ?? null,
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
			log('warn', 'availability toggle profile unavailable', { correlationId });
			return fail(404, { message: 'We could not find your profile.' });
		}
		log('info', 'availability toggle requested', {
			correlationId,
			previousState: current.value.availability.state
		});

		const result =
			current.value.availability.state === 'not_available'
				? await setAvailabilityForOwner(db, locals.auth.userId!, correlationId, now)
				: await clearAvailabilityForOwner(db, locals.auth.userId!, correlationId, now);

		if (!result.ok) {
			log('warn', 'availability toggle failed', { correlationId });
			return fail(400, { message: 'Could not update your availability.' });
		}
		log('info', 'availability toggle completed', { correlationId, state: result.value.state });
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
