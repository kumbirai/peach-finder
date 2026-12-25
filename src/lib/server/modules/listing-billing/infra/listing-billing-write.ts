import { eq } from 'drizzle-orm';
import type { Database, Transaction } from '../../../db';
import type { ProviderProfileId } from '../../../shared/ids';
import { listings } from './schema';

export async function savePaymentMethod(
	db: Database,
	providerProfileId: ProviderProfileId,
	input: {
		pspCustomerRef: string;
		pspCustomerEmail: string;
		pspAuthorizationCode: string;
		cardLast4: string;
		cardBrand: string;
		now: Date;
	}
): Promise<void> {
	await db
		.update(listings)
		.set({
			pspCustomerRef: input.pspCustomerRef,
			pspCustomerEmail: input.pspCustomerEmail,
			pspAuthorizationCode: input.pspAuthorizationCode,
			cardLast4: input.cardLast4,
			cardBrand: input.cardBrand,
			updatedAt: input.now
		})
		.where(eq(listings.providerProfileId, providerProfileId));
}

/**
 * Forgets the saved card: renewals become prepaid top-ups. The listing stays live until the end
 * of whatever is already paid; nothing about the listing state changes here.
 */
export async function removePaymentMethod(
	db: Database,
	providerProfileId: ProviderProfileId,
	now: Date
): Promise<boolean> {
	const rows = await db
		.update(listings)
		.set({
			pspCustomerRef: null,
			pspCustomerEmail: null,
			pspAuthorizationCode: null,
			cardLast4: null,
			cardBrand: null,
			updatedAt: now
		})
		.where(eq(listings.providerProfileId, providerProfileId))
		.returning({ providerProfileId: listings.providerProfileId });
	return rows.length > 0;
}

export async function cancelListingRenewal(
	db: Database,
	providerProfileId: ProviderProfileId,
	now: Date
): Promise<boolean> {
	const rows = await db
		.update(listings)
		.set({
			cancelAtPeriodEnd: true,
			updatedAt: now
		})
		.where(eq(listings.providerProfileId, providerProfileId))
		.returning({ state: listings.state });

	return rows.length > 0;
}

export async function getListingBillingRow(
	db: Database | Transaction,
	providerProfileId: ProviderProfileId
): Promise<typeof listings.$inferSelect | null> {
	const rows = await db
		.select()
		.from(listings)
		.where(eq(listings.providerProfileId, providerProfileId))
		.limit(1);
	return rows[0] ?? null;
}
