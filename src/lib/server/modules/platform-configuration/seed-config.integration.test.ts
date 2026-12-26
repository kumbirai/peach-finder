import { describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { withTestDatabase } from '../../db/test-harness';
import type { Database } from '../../db';
import {
	ConfigSeedError,
	DEPLOYMENT_DEFAULT_SOURCES,
	getConfig,
	loadConfigCache,
	seedPlatform,
	updateConfig
} from './index';
import { resetConfigCacheForTests } from './infra/config-cache';
import { seedConfig } from './infra/seed-config';
import { config } from './infra/schema';
import { users } from '../identity-and-access/infra/schema';
import { auditLog, outbox } from '../../shared/schema';
import { asId } from '../../shared/ids';
import { SystemClock } from '../../shared/clock';
import { createAuthContext } from '../../shared/auth-context';

const ADMIN_ID = asId<'UserId'>('01900000-0000-7000-8000-000000000096');
const LISTING_KEY = 'listing-billing.listing_price_cents';
const FEATURING_KEY = 'listing-billing.featuring_price_cents';

function deploymentPrices(listingCents: number, featuringCents: number) {
	return {
		[DEPLOYMENT_DEFAULT_SOURCES[LISTING_KEY].envName]: String(listingCents),
		[DEPLOYMENT_DEFAULT_SOURCES[FEATURING_KEY].envName]: String(featuringCents)
	};
}

async function storedValue(db: Database, key: string): Promise<unknown> {
	const rows = await db.select().from(config).where(eq(config.key, key));
	return rows[0]?.value;
}

async function seedAudits(db: Database) {
	return db
		.select()
		.from(auditLog)
		.where(and(eq(auditLog.action, 'config.change'), eq(auditLog.actorRole, 'system')));
}

async function configChangedEvents(db: Database) {
	return db.select().from(outbox).where(eq(outbox.eventName, 'ConfigChanged'));
}

describe('platform config seed from deployment defaults', () => {
	it('applies deployment prices until an admin takes the setting over', async () => {
		resetConfigCacheForTests();
		await withTestDatabase(async (db) => {
			await seedPlatform(db, deploymentPrices(19_900, 9_900));
			await loadConfigCache(db);
			expect(getConfig(LISTING_KEY)).toBe(19_900);
			expect(getConfig(FEATURING_KEY)).toBe(9_900);
			expect(await seedAudits(db)).toHaveLength(0);

			await seedPlatform(db, deploymentPrices(19_900, 9_900));
			expect(await seedAudits(db)).toHaveLength(0);
			expect(await configChangedEvents(db)).toHaveLength(0);

			await Promise.all([
				seedConfig(db, deploymentPrices(24_900, 9_900)),
				seedConfig(db, deploymentPrices(24_900, 9_900))
			]);
			expect(await storedValue(db, LISTING_KEY)).toBe(24_900);
			const audits = await seedAudits(db);
			expect(audits).toHaveLength(1);
			expect(audits[0]?.metadata).toEqual({
				key: LISTING_KEY,
				previousValue: 19_900,
				newValue: 24_900,
				source: 'deployment_default'
			});
			const events = await configChangedEvents(db);
			expect(events).toHaveLength(1);
			expect(events[0]?.payload).toEqual({ configKey: LISTING_KEY, newValue: 24_900 });

			await db.insert(users).values({
				id: ADMIN_ID,
				displayName: 'Platform Admin',
				email: 'pricing-admin@example.com',
				isAdmin: true,
				status: 'active'
			});
			const saved = await updateConfig(db, {
				key: LISTING_KEY,
				value: 17_500,
				actor: createAuthContext({
					userId: ADMIN_ID,
					role: 'admin',
					sessionId: null,
					ipAddress: '127.0.0.1'
				}),
				clock: new SystemClock(),
				correlationId: 'test-admin-price'
			});
			expect(saved.ok).toBe(true);

			await seedPlatform(db, deploymentPrices(29_900, 12_900));
			expect(await storedValue(db, LISTING_KEY)).toBe(17_500);
			expect(await storedValue(db, FEATURING_KEY)).toBe(12_900);

			resetConfigCacheForTests();
			await loadConfigCache(db);
			expect(getConfig(LISTING_KEY)).toBe(17_500);
			expect(getConfig(FEATURING_KEY)).toBe(12_900);
		});
	}, 120_000);

	it('refuses to seed without deployment prices and writes nothing', async () => {
		resetConfigCacheForTests();
		await withTestDatabase(async (db) => {
			const listingEnv = DEPLOYMENT_DEFAULT_SOURCES[LISTING_KEY].envName;
			const beforeSeed = await db.select().from(config);
			await expect(seedPlatform(db, { [listingEnv]: '19900' })).rejects.toThrow(ConfigSeedError);
			await expect(seedPlatform(db, { [listingEnv]: 'R199' })).rejects.toThrow(
				new RegExp(listingEnv)
			);
			expect(await db.select().from(config)).toEqual(beforeSeed);
			expect(await storedValue(db, LISTING_KEY)).toBeUndefined();
		});
	}, 120_000);
});
