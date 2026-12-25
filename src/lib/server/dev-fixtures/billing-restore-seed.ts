import { json, type RequestHandler } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { asId, type ProviderProfileId } from '$lib/server/shared/ids';
import { runSearchProjectionReconcile } from '$lib/server/modules/discovery-search';
import { publishProfileForOwner } from '$lib/server/modules/provider-profile';
import { providerProfiles } from '$lib/server/modules/provider-profile/infra/schema';
import { dispatchUndispatchedBillingSubscribers } from '$lib/server/modules/listing-billing/infra/dev-dispatch';
import { forceLapseFeaturing } from '$lib/server/modules/listing-billing/infra/featuring-transitions';
import {
	creditEntries,
	invoices,
	listings
} from '$lib/server/modules/listing-billing/infra/schema';
import { SEED_DUAL_ROLE_PROFILE_ID, SEED_TRIAL_ENDS_AT } from '../../../../scripts/seed-core';

export const _requiredRole: Role = 'anonymous';

const PROFILE = asId<'ProviderProfileId'>(SEED_DUAL_ROLE_PROFILE_ID) as ProviderProfileId;

/**
 * Dev-only: put the dual-role provider's billing back exactly as seed-core leaves it — free period
 * ending SEED_TRIAL_ENDS_AT, no card, no credit, no open bills, no featuring, profile published —
 * so billing specs arrange their own state instead of depending on the order they run in.
 */
export const POST: RequestHandler = async ({ locals }) => {
	if (process.env.ALLOW_DEV_HELPERS !== '1') {
		return new Response('Not found', { status: 404 });
	}
	const db = getDb();
	const now = new Date();

	await db.transaction(async (tx) => {
		await forceLapseFeaturing(tx, {
			providerProfileId: PROFILE,
			now,
			correlationId: locals.correlationId,
			reason: 'cancelled'
		});
		await tx
			.update(listings)
			.set({
				state: 'free_listed',
				trialEndsAt: SEED_TRIAL_ENDS_AT,
				graceEndsAt: null,
				currentPeriodEndsAt: null,
				cancelAtPeriodEnd: false,
				billingContinuity: 'new',
				pspCustomerRef: null,
				pspCustomerEmail: null,
				pspAuthorizationCode: null,
				cardLast4: null,
				cardBrand: null,
				updatedAt: now
			})
			.where(eq(listings.providerProfileId, PROFILE));
		await tx.delete(creditEntries).where(eq(creditEntries.providerProfileId, PROFILE));
		await tx
			.update(invoices)
			.set({ status: 'void' })
			.where(and(eq(invoices.providerProfileId, PROFILE), eq(invoices.status, 'pending')));
	});

	const [profile] = await db
		.select({ ownerId: providerProfiles.ownerId, publishState: providerProfiles.publishState })
		.from(providerProfiles)
		.where(eq(providerProfiles.id, PROFILE));
	if (!profile) return json({ error: 'Seed provider missing' }, { status: 500 });
	if (profile.publishState !== 'published') {
		const published = await publishProfileForOwner(
			db,
			asId<'UserId'>(profile.ownerId),
			locals.correlationId,
			now
		);
		if (!published.ok) {
			return json({ error: `Could not republish: ${published.error.kind}` }, { status: 500 });
		}
	}
	await dispatchUndispatchedBillingSubscribers(db);
	await runSearchProjectionReconcile(db, now);

	return json({ data: { providerProfileId: PROFILE, state: 'free_listed' } });
};
