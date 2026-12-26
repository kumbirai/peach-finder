import { isDeepStrictEqual } from 'node:util';
import { eq } from 'drizzle-orm';
import type { Database } from '../../../db';
import { writeAudit } from '../../../shared/audit';
import { asInstant } from '../../../shared/clock';
import { newId } from '../../../shared/ids';
import { publish } from '../../../shared/outbox';
import {
	CONFIG_KEYS,
	DEPLOYMENT_DEFAULT_KEYS,
	PLATFORM_CONFIG_AUDIT_TARGET_ID,
	type ConfigSnapshot,
	type DeploymentDefaultKey
} from '../domain/config-registry';
import { resolveSeedConfig, type DeploymentEnv } from './deployment-defaults';
import { config } from './schema';

const SEED_CORRELATION_ID = 'seed:platform-config';

export class ConfigSeedError extends Error {
	constructor(issues: readonly string[]) {
		super(`Platform configuration cannot be seeded: ${issues.join(' ')}`);
		this.name = 'ConfigSeedError';
	}
}

/**
 * Inserts every missing setting, then moves each deployment-supplied setting to the deployment's
 * value while no admin has saved it from the console. Admin-saved values are never overwritten.
 */
export async function seedConfig(db: Database, env: DeploymentEnv): Promise<void> {
	const resolved = resolveSeedConfig(env);
	if (!resolved.ok) {
		throw new ConfigSeedError(resolved.error);
	}
	const snapshot = resolved.value;
	for (const key of CONFIG_KEYS) {
		await db
			.insert(config)
			.values({ key, value: snapshot[key], updatedAt: new Date(), updatedBy: null })
			.onConflictDoNothing({ target: config.key });
	}
	for (const key of DEPLOYMENT_DEFAULT_KEYS) {
		await applyDeploymentDefault(db, key, snapshot);
	}
}

async function applyDeploymentDefault(
	db: Database,
	key: DeploymentDefaultKey,
	snapshot: ConfigSnapshot
): Promise<void> {
	const nextValue = snapshot[key];
	await db.transaction(async (tx) => {
		const rows = await tx.select().from(config).where(eq(config.key, key)).for('update').limit(1);
		const row = rows[0];
		if (!row || row.updatedBy !== null || isDeepStrictEqual(row.value, nextValue)) {
			return;
		}
		const now = new Date();
		await tx.update(config).set({ value: nextValue, updatedAt: now }).where(eq(config.key, key));
		await writeAudit(tx, {
			actorId: null,
			actorRole: 'system',
			action: 'config.change',
			targetType: 'platform_config',
			targetId: PLATFORM_CONFIG_AUDIT_TARGET_ID,
			metadata: {
				key,
				previousValue: row.value,
				newValue: nextValue,
				source: 'deployment_default'
			},
			correlationId: SEED_CORRELATION_ID
		});
		await publish(tx, {
			eventId: newId<'OutboxEventId'>(),
			eventName: 'ConfigChanged',
			version: 1,
			occurredAt: asInstant(now.toISOString()),
			payload: { configKey: key, newValue: nextValue },
			correlationId: SEED_CORRELATION_ID
		});
	});
}
