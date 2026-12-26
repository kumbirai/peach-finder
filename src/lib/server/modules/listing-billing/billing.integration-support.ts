import { eq, sql } from 'drizzle-orm';
import type { Database } from '../../db';
import {
	seedCore,
	SEED_DUAL_ROLE_PROFILE_ID,
	SEED_DUAL_ROLE_USER_ID
} from '../../../../../scripts/seed-core';
import {
	DEPLOYMENT_DEFAULT_SOURCES,
	loadConfigCache,
	overwriteCachedConfig,
	seedPlatform
} from '../platform-configuration';
import type { ConfigKey, ConfigValue, DeploymentEnv } from '../platform-configuration';
import { publicAppOrigin } from '../../env';
import { asId, type ProviderProfileId, type UserId } from '../../shared/ids';
import { VOUCHER_ISSUERS } from './domain/payment-rails';
import { getFakeOpenBankingProvider } from './infra/fake-open-banking';
import { getFakePaymentGateway } from './infra/fake-payment-gateway';
import { getFakeVoucherIssuer } from './infra/fake-voucher-issuers';
import { createPaymentAdapters } from './infra/payment-adapters';
import { creditEntries, invoices, listings } from './infra/schema';

/** Shared setup for listing-billing integration tests. Not imported by application code. */
export const PROVIDER = asId<'ProviderProfileId'>(SEED_DUAL_ROLE_PROFILE_ID) as ProviderProfileId;
export const OWNER = asId<'UserId'>(SEED_DUAL_ROLE_USER_ID) as UserId;
export const ORIGIN = publicAppOrigin();

/**
 * Fixed prices for billing tests, so their arithmetic never follows whatever the
 * developer's or CI's deployment prices happen to be.
 */
export const TEST_LISTING_PRICE_CENTS = 9900;
export const TEST_FEATURING_PRICE_CENTS = 4900;

export const BILLING_TEST_ENV: DeploymentEnv = {
	[DEPLOYMENT_DEFAULT_SOURCES['listing-billing.listing_price_cents'].envName]:
		String(TEST_LISTING_PRICE_CENTS),
	[DEPLOYMENT_DEFAULT_SOURCES['listing-billing.featuring_price_cents'].envName]: String(
		TEST_FEATURING_PRICE_CENTS
	)
};

export const SAVED_CARD = {
	pspCustomerRef: 'CUS_test',
	pspCustomerEmail: 'dual@example.com',
	pspAuthorizationCode: 'AUTH_test',
	cardLast4: '4242',
	cardBrand: 'Visa'
} as const;

export const NO_CARD = {
	pspCustomerRef: null,
	pspCustomerEmail: null,
	pspAuthorizationCode: null,
	cardLast4: null,
	cardBrand: null
} as const;

export const EFT_BANK = {
	'listing-billing.eft_bank_name': 'Example Bank',
	'listing-billing.eft_account_name': 'Peach Finder (Pty) Ltd',
	'listing-billing.eft_account_number': '62123456789',
	'listing-billing.eft_branch_code': '250655'
} as const;

export function resetPaymentFakes(): void {
	getFakePaymentGateway(ORIGIN).reset();
	getFakeOpenBankingProvider(ORIGIN).reset();
	for (const issuer of VOUCHER_ISSUERS) getFakeVoucherIssuer(issuer).reset();
}

export async function setupBillingDatabase(db: Database): Promise<void> {
	resetPaymentFakes();
	await seedPlatform(db, BILLING_TEST_ENV);
	await loadConfigCache(db);
	await seedCore(db);
}

export function setConfig<K extends ConfigKey>(key: K, value: ConfigValue<K>): void {
	overwriteCachedConfig(key, value);
}

/** Every rail on, with EFT bank details and all three voucher issuers. */
export function enableAllRails(): void {
	setConfig('listing-billing.enabled_rails', [
		'card',
		'paystack_eft',
		'open_banking',
		'voucher',
		'manual_eft'
	]);
	setConfig('listing-billing.voucher_issuers', ['1voucher', 'ott', 'bluvoucher']);
	for (const [key, value] of Object.entries(EFT_BANK)) {
		setConfig(key as keyof typeof EFT_BANK, value);
	}
}

export function adapters() {
	return createPaymentAdapters(ORIGIN);
}

export async function setListing(
	db: Database,
	updates: Partial<typeof listings.$inferInsert>
): Promise<void> {
	await db
		.update(listings)
		.set({ ...updates, updatedAt: new Date() })
		.where(eq(listings.providerProfileId, PROVIDER));
}

export async function readListing(db: Database) {
	const rows = await db.select().from(listings).where(eq(listings.providerProfileId, PROVIDER));
	const row = rows[0];
	if (!row) throw new Error('Seeded listing missing');
	return row;
}

export async function invoicesOf(db: Database) {
	return db.select().from(invoices).where(eq(invoices.providerProfileId, PROVIDER));
}

export async function creditOf(db: Database): Promise<number> {
	const rows = await db
		.select({ balance: sql<number>`coalesce(sum(${creditEntries.amountCents}), 0)::int` })
		.from(creditEntries)
		.where(eq(creditEntries.providerProfileId, PROVIDER));
	return rows[0]?.balance ?? 0;
}

export async function countRows(db: Database, query: ReturnType<typeof sql>): Promise<number> {
	const rows = (await db.execute(query)) as unknown as Array<{ count: number }>;
	return Number(rows[0]?.count ?? 0);
}
