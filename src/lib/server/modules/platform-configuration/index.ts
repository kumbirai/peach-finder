import sanitizeHtml from 'sanitize-html';
import { and, eq, sql } from 'drizzle-orm';
import { pickNearestArea } from '../../../geo/haversine';
import type { Database, Transaction } from '../../db';
import { areas, config, lexiconEntries } from './infra/schema';
import {
	CONFIG_DEFAULTS,
	CONFIG_KEYS,
	ConfigRegistry,
	PLATFORM_CONFIG_AUDIT_TARGET_ID,
	isConfigKey,
	validateCrossKeys,
	type ConfigKey,
	type ConfigSnapshot,
	type ConfigValue
} from './domain/config-registry';
import { seedConfig, ConfigSeedError } from './infra/seed-config';
import { DEPLOYMENT_DEFAULT_SOURCES, type DeploymentEnv } from './infra/deployment-defaults';
import {
	getConfig,
	loadConfigCache,
	refreshConfigKey,
	maybeRefreshAll,
	overwriteCachedConfig,
	forceConfigTtlElapsed,
	resetConfigCacheForTests
} from './infra/config-cache';
import { newId, type AreaId, type LexiconEntryId, type UserId } from '../../shared/ids';
import { Err, Ok, type Result, type UseCaseError } from '../../shared/result';
import { writeAudit } from '../../shared/audit';
import { auditLog, idempotencyLedger } from '../../shared/schema';
import { stripForbiddenExportKeys } from './infra/export-sanitize';
import { publish } from '../../shared/outbox';
import { asInstant, type Clock } from '../../shared/clock';
import type { AuthContext } from '../../shared/auth-context';
import {
	parseMapsTo,
	synonymPointsAtItself,
	LEXICON_ENTRY_TYPES,
	type LexiconEntryType
} from '../discovery-search';
import { exportFor as identityExportFor } from '../identity-and-access';
import * as providerProfile from '../provider-profile';
import * as providerAvailability from '../provider-availability';
import * as directMessaging from '../direct-messaging';
import * as providerReviews from '../provider-reviews';
import * as trustAndSafety from '../trust-and-safety';
import * as listingBilling from '../listing-billing';
import * as userNotifications from '../user-notifications';
import * as mediaProcessing from '../media-processing';

export {
	getConfig,
	loadConfigCache,
	refreshConfigKey,
	maybeRefreshAll,
	overwriteCachedConfig,
	forceConfigTtlElapsed,
	resetConfigCacheForTests
};
export { areas } from './infra/schema';
export {
	stripForbiddenExportKeys,
	exportPayloadHasForbiddenMaterial
} from './infra/export-sanitize';
export {
	CONFIG_KEYS,
	CONFIG_DEFAULTS,
	DEPLOYMENT_DEFAULT_SOURCES,
	ConfigSeedError,
	isConfigKey,
	type ConfigKey,
	type ConfigValue,
	type DeploymentEnv
};
export { submitSupportContact } from './app/submit-support-contact';
export {
	isValidAuditCursor,
	listRecentAuditEntries,
	readAuditLog,
	type AuditLogEntryDto,
	type AuditLogFilters,
	type ReadAuditLogOptions,
	type ReadAuditLogResult,
	type RecentAuditQuery
} from './infra/read-audit-log';

const SAFETY_SANITIZE: sanitizeHtml.IOptions = {
	allowedTags: ['p', 'strong', 'em', 'a', 'ul', 'ol', 'li', 'br'],
	allowedAttributes: { a: ['href'] }
};

const ZA_AREAS: Array<{
	slug: string;
	name: string;
	lat: number;
	lng: number;
	parent?: string;
}> = [
	{ slug: 'johannesburg', name: 'Johannesburg', lat: -26.2041, lng: 28.0473 },
	{ slug: 'sandton', name: 'Sandton', lat: -26.1076, lng: 28.0567, parent: 'johannesburg' },
	{ slug: 'rosebank', name: 'Rosebank', lat: -26.1448, lng: 28.0416, parent: 'johannesburg' },
	{ slug: 'pretoria', name: 'Pretoria', lat: -25.7479, lng: 28.2293 },
	{ slug: 'cape-town', name: 'Cape Town', lat: -33.9249, lng: 18.4241 },
	{ slug: 'sea-point', name: 'Sea Point', lat: -33.9169, lng: 18.3876, parent: 'cape-town' },
	{ slug: 'durban', name: 'Durban', lat: -29.8587, lng: 31.0218 },
	// Approximate place centres from GeoNames.
	{ slug: 'bryanston', name: 'Bryanston', lat: -26.0521, lng: 28.0281, parent: 'johannesburg' },
	{ slug: 'midrand', name: 'Midrand', lat: -25.976, lng: 28.118, parent: 'johannesburg' },
	{ slug: 'randburg', name: 'Randburg', lat: -26.0941, lng: 28.0012, parent: 'johannesburg' },
	{ slug: 'roodepoort', name: 'Roodepoort', lat: -26.1625, lng: 27.8725, parent: 'johannesburg' },
	{ slug: 'soweto', name: 'Soweto', lat: -26.2678, lng: 27.8585, parent: 'johannesburg' },
	{ slug: 'centurion', name: 'Centurion', lat: -25.8589, lng: 28.1858, parent: 'pretoria' },
	{ slug: 'soshanguve', name: 'Soshanguve', lat: -25.4729, lng: 28.0992, parent: 'pretoria' },
	{ slug: 'camps-bay', name: 'Camps Bay', lat: -33.9517, lng: 18.3844, parent: 'cape-town' },
	{ slug: 'claremont', name: 'Claremont', lat: -33.9667, lng: 18.4667, parent: 'cape-town' },
	{ slug: 'kalk-bay', name: 'Kalk Bay', lat: -34.1262, lng: 18.45, parent: 'cape-town' },
	{ slug: 'somerset-west', name: 'Somerset West', lat: -34.084, lng: 18.8211, parent: 'cape-town' },
	{ slug: 'umhlanga', name: 'uMhlanga', lat: -29.7167, lng: 31.0667, parent: 'durban' },
	{ slug: 'westville', name: 'Westville', lat: -29.8308, lng: 30.9286, parent: 'durban' },
	{ slug: 'bloemfontein', name: 'Bloemfontein', lat: -29.1211, lng: 26.214 },
	{ slug: 'gqeberha', name: 'Gqeberha', lat: -33.9611, lng: 25.6149 },
	{ slug: 'kimberley', name: 'Kimberley', lat: -28.7323, lng: 24.7623 },
	{ slug: 'mbombela', name: 'Mbombela', lat: -25.4751, lng: 30.9693 },
	{ slug: 'pietermaritzburg', name: 'Pietermaritzburg', lat: -29.6168, lng: 30.3928 },
	{ slug: 'polokwane', name: 'Polokwane', lat: -23.9045, lng: 29.4689 },
	{ slug: 'rustenburg', name: 'Rustenburg', lat: -25.6676, lng: 27.2421 },
	{ slug: 'stellenbosch', name: 'Stellenbosch', lat: -33.9346, lng: 18.8668 }
];

const LEXICON_SEED: Array<{ term: string; entryType: LexiconEntryType; mapsTo: unknown }> = [
	{ term: 'english', entryType: 'language', mapsTo: { language: 'en' } },
	{ term: 'afrikaans', entryType: 'language', mapsTo: { language: 'af' } },
	{ term: 'zulu', entryType: 'language', mapsTo: { language: 'zu' } },
	{ term: 'speaks zulu', entryType: 'language', mapsTo: { language: 'zu' } },
	{ term: 'xhosa', entryType: 'language', mapsTo: { language: 'xh' } },
	{ term: 'sesotho', entryType: 'language', mapsTo: { language: 'st' } },
	{
		term: 'deep tissue',
		entryType: 'service_term',
		mapsTo: { serviceTagId: '01900000-0000-7000-8000-000000000201' }
	},
	{
		term: 'swedish',
		entryType: 'service_term',
		mapsTo: { serviceTagId: '01900000-0000-7000-8000-000000000202' }
	},
	{
		term: 'sports massage',
		entryType: 'service_term',
		mapsTo: { serviceTagId: '01900000-0000-7000-8000-000000000203' }
	},
	{ term: 'available now', entryType: 'intent_availability', mapsTo: { filter: 'available_now' } },
	{
		term: 'available tonight',
		entryType: 'intent_availability',
		mapsTo: { filter: 'available_now' }
	},
	{ term: 'highly rated', entryType: 'intent_rating', mapsTo: { filter: 'highly_rated' } },
	{ term: 'verified', entryType: 'intent_verification', mapsTo: { filter: 'verified' } },
	{ term: 'near me', entryType: 'intent_proximity', mapsTo: { filter: 'near_me' } }
];

export async function seedPlatform(db: Database, env: DeploymentEnv = process.env): Promise<void> {
	await seedConfig(db, env);

	const slugToId = new Map<string, string>();
	for (const area of ZA_AREAS) {
		const existing = await db.select().from(areas).where(eq(areas.slug, area.slug)).limit(1);
		if (existing[0]) {
			slugToId.set(area.slug, existing[0].id);
			continue;
		}
		const id = newId<'AreaId'>();
		slugToId.set(area.slug, id);
		await db.insert(areas).values({
			id,
			name: area.name,
			slug: area.slug,
			parentAreaId: area.parent ? (slugToId.get(area.parent) ?? null) : null,
			centroidLat: area.lat,
			centroidLng: area.lng,
			isActive: true,
			createdAt: new Date()
		});
	}

	for (const entry of LEXICON_SEED) {
		const existing = await db
			.select({ id: lexiconEntries.id })
			.from(lexiconEntries)
			.where(
				and(
					sql`lower(${lexiconEntries.term}) = lower(${entry.term})`,
					eq(lexiconEntries.entryType, entry.entryType),
					eq(lexiconEntries.isActive, true)
				)
			)
			.limit(1);
		if (existing[0]) {
			await db
				.update(lexiconEntries)
				.set({ mapsTo: entry.mapsTo, updatedAt: new Date() })
				.where(eq(lexiconEntries.id, existing[0].id));
			continue;
		}
		await db.insert(lexiconEntries).values({
			id: newId<'LexiconEntryId'>(),
			term: entry.term,
			entryType: entry.entryType,
			mapsTo: entry.mapsTo,
			isActive: true,
			createdAt: new Date(),
			updatedAt: new Date()
		});
	}
}

export async function listConfig(): Promise<
	Array<{ key: ConfigKey; value: unknown; adminEditable: boolean }>
> {
	return CONFIG_KEYS.map((key) => ({
		key,
		value: getConfig(key),
		adminEditable: key !== 'provider-availability.active_week_window_days'
	}));
}

export async function updateConfig(
	db: Database,
	input: {
		key: string;
		value: unknown;
		actor: AuthContext;
		clock: Clock;
		correlationId: string;
	}
): Promise<Result<{ key: ConfigKey; value: unknown }, UseCaseError>> {
	if (!isConfigKey(input.key)) {
		return Err({ kind: 'not_found', resource: 'config' });
	}
	if (input.key === 'provider-availability.active_week_window_days') {
		return Err({
			kind: 'forbidden',
			reason: 'That value is computed, not editable.'
		});
	}
	let value = input.value;
	if (input.key === 'platform-configuration.safety_info_html' && typeof value === 'string') {
		value = sanitizeHtml(value, SAFETY_SANITIZE);
	}
	const parsed = ConfigRegistry[input.key].safeParse(value);
	if (!parsed.success) {
		return Err({
			kind: 'validation_failed',
			issues: parsed.error.issues.map((issue) => ({
				path: issue.path.join('.') || input.key,
				message: issue.message
			}))
		});
	}

	const next = Object.fromEntries(CONFIG_KEYS.map((k) => [k, getConfig(k)])) as ConfigSnapshot;
	next[input.key] = parsed.data as never;
	const cross = validateCrossKeys(next);
	if (cross.length > 0) {
		return Err({ kind: 'validation_failed', issues: cross });
	}

	await db.transaction(async (tx: Transaction) => {
		await tx
			.update(config)
			.set({
				value: parsed.data,
				updatedAt: new Date(input.clock.now()),
				updatedBy: input.actor.userId
			})
			.where(eq(config.key, input.key));
		await writeAudit(tx, {
			actorId: input.actor.userId,
			actorRole: 'admin',
			action: 'config.change',
			targetType: 'platform_config',
			targetId: PLATFORM_CONFIG_AUDIT_TARGET_ID,
			metadata: { key: input.key, newValue: parsed.data },
			correlationId: input.correlationId
		});
		await publish(tx, {
			eventId: newId<'OutboxEventId'>(),
			eventName: 'ConfigChanged',
			version: 1,
			occurredAt: asInstant(input.clock.now()),
			payload: { configKey: input.key, newValue: parsed.data },
			correlationId: input.correlationId
		});
	});

	await refreshConfigKey(db, input.key);
	return Ok({ key: input.key, value: parsed.data });
}

export async function listAreas(db: Database) {
	return db.select().from(areas);
}

/** Active areas a seeker can name in a natural-language query ("massage in Sandton"). */
export async function listActiveSearchAreas(
	db: Database
): Promise<Array<{ slug: string; name: string }>> {
	return db
		.select({ slug: areas.slug, name: areas.name })
		.from(areas)
		.where(eq(areas.isActive, true));
}

export async function getActiveAreaById(
	db: Database,
	areaId: string
): Promise<{ id: string; name: string } | null> {
	const rows = await db
		.select({ id: areas.id, name: areas.name })
		.from(areas)
		.where(and(eq(areas.id, areaId), eq(areas.isActive, true)))
		.limit(1);
	return rows[0] ?? null;
}

export async function findNearestActiveArea(
	db: Database,
	lat: number,
	lng: number
): Promise<{ slug: string; name: string; centroidLat: number; centroidLng: number } | null> {
	if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
		return null;
	}
	const rows = await db
		.select({
			slug: areas.slug,
			name: areas.name,
			centroidLat: areas.centroidLat,
			centroidLng: areas.centroidLng
		})
		.from(areas)
		.where(eq(areas.isActive, true));
	return pickNearestArea(rows, lat, lng);
}

export async function getActiveAreaBySlug(
	db: Database,
	slug: string
): Promise<{ id: string; name: string; centroidLat: number; centroidLng: number } | null> {
	const rows = await db
		.select({
			id: areas.id,
			name: areas.name,
			centroidLat: areas.centroidLat,
			centroidLng: areas.centroidLng
		})
		.from(areas)
		.where(and(eq(areas.slug, slug), eq(areas.isActive, true)))
		.limit(1);
	return rows[0] ?? null;
}

export async function createArea(
	db: Database,
	input: {
		name: string;
		slug: string;
		centroidLat: number;
		centroidLng: number;
		parentAreaId?: string | null;
		actor: AuthContext;
		correlationId: string;
	}
): Promise<Result<{ id: AreaId }, UseCaseError>> {
	if (
		input.centroidLat < -90 ||
		input.centroidLat > 90 ||
		input.centroidLng < -180 ||
		input.centroidLng > 180
	) {
		return Err({
			kind: 'validation_failed',
			issues: [{ path: 'centroid', message: 'Enter a valid latitude and longitude.' }]
		});
	}
	const id = newId<'AreaId'>();
	try {
		await db.transaction(async (tx) => {
			await tx.insert(areas).values({
				id,
				name: input.name,
				slug: input.slug,
				parentAreaId: input.parentAreaId ?? null,
				centroidLat: input.centroidLat,
				centroidLng: input.centroidLng,
				isActive: true,
				createdAt: new Date()
			});
			await writeAudit(tx, {
				actorId: input.actor.userId,
				actorRole: 'admin',
				action: 'platform-configuration.area_change',
				targetType: 'area',
				targetId: id,
				correlationId: input.correlationId
			});
		});
	} catch {
		return Err({ kind: 'conflict', reason: 'That area slug is already in use.' });
	}
	return Ok({ id });
}

export async function updateArea(
	db: Database,
	input: {
		id: string;
		name?: string;
		centroidLat?: number;
		centroidLng?: number;
		parentAreaId?: string | null;
		isActive?: boolean;
		actor: AuthContext;
		correlationId: string;
	}
): Promise<Result<{ id: string }, UseCaseError>> {
	const patch: Partial<typeof areas.$inferInsert> = {};
	if (input.name !== undefined) patch.name = input.name;
	if (input.centroidLat !== undefined) patch.centroidLat = input.centroidLat;
	if (input.centroidLng !== undefined) patch.centroidLng = input.centroidLng;
	if (input.parentAreaId !== undefined) patch.parentAreaId = input.parentAreaId;
	if (input.isActive !== undefined) patch.isActive = input.isActive;
	await db.transaction(async (tx) => {
		await tx.update(areas).set(patch).where(eq(areas.id, input.id));
		await writeAudit(tx, {
			actorId: input.actor.userId,
			actorRole: 'admin',
			action: 'platform-configuration.area_change',
			targetType: 'area',
			targetId: input.id,
			correlationId: input.correlationId
		});
	});
	return Ok({ id: input.id });
}

export async function listLexicon(db: Database) {
	return db.select().from(lexiconEntries);
}

export async function getActiveLexiconForSearch(db: Database) {
	return db
		.select({
			term: lexiconEntries.term,
			entryType: lexiconEntries.entryType,
			mapsTo: lexiconEntries.mapsTo
		})
		.from(lexiconEntries)
		.where(eq(lexiconEntries.isActive, true));
}

export async function createLexiconEntry(
	db: Database,
	input: {
		term: string;
		entryType: string;
		mapsTo: unknown;
		actor: AuthContext;
		correlationId: string;
	}
): Promise<Result<{ id: LexiconEntryId }, UseCaseError>> {
	if (!LEXICON_ENTRY_TYPES.includes(input.entryType as LexiconEntryType)) {
		return Err({
			kind: 'validation_failed',
			issues: [{ path: 'entryType', message: 'Unknown lexicon entry type.' }]
		});
	}
	const maps = parseMapsTo(input.entryType as LexiconEntryType, input.mapsTo);
	if (!maps.success) {
		return Err({
			kind: 'validation_failed',
			issues: [{ path: 'mapsTo', message: 'That mapping does not match this entry type.' }]
		});
	}
	if (input.entryType === 'synonym' && synonymPointsAtItself(input.term, maps.data)) {
		return Err({
			kind: 'validation_failed',
			issues: [{ path: 'mapsTo', message: 'A synonym cannot point at itself.' }]
		});
	}
	const id = newId<'LexiconEntryId'>();
	await db.transaction(async (tx) => {
		await tx.insert(lexiconEntries).values({
			id,
			term: input.term,
			entryType: input.entryType,
			mapsTo: maps.data,
			isActive: true,
			createdAt: new Date(),
			updatedAt: new Date()
		});
		await writeAudit(tx, {
			actorId: input.actor.userId,
			actorRole: 'admin',
			action: 'platform-configuration.lexicon_change',
			targetType: 'lexicon_entry',
			targetId: id,
			correlationId: input.correlationId
		});
	});
	return Ok({ id });
}

export async function updateLexiconEntry(
	db: Database,
	input: {
		id: string;
		term?: string;
		mapsTo?: unknown;
		entryType?: string;
		isActive?: boolean;
		actor: AuthContext;
		correlationId: string;
	}
): Promise<Result<{ id: string }, UseCaseError>> {
	const existing = await db
		.select()
		.from(lexiconEntries)
		.where(eq(lexiconEntries.id, input.id))
		.limit(1);
	const row = existing[0];
	if (!row) return Err({ kind: 'not_found', resource: 'lexicon_entry' });
	const entryType = (input.entryType ?? row.entryType) as LexiconEntryType;
	const term = input.term ?? row.term;
	let mapsTo = row.mapsTo;
	if (input.mapsTo !== undefined) {
		const maps = parseMapsTo(entryType, input.mapsTo);
		if (!maps.success) {
			return Err({
				kind: 'validation_failed',
				issues: [{ path: 'mapsTo', message: 'That mapping does not match this entry type.' }]
			});
		}
		mapsTo = maps.data;
	}
	if (entryType === 'synonym' && synonymPointsAtItself(term, mapsTo)) {
		return Err({
			kind: 'validation_failed',
			issues: [{ path: 'mapsTo', message: 'A synonym cannot point at itself.' }]
		});
	}
	await db.transaction(async (tx) => {
		await tx
			.update(lexiconEntries)
			.set({
				term,
				entryType,
				mapsTo,
				isActive: input.isActive ?? row.isActive,
				updatedAt: new Date()
			})
			.where(eq(lexiconEntries.id, input.id));
		await writeAudit(tx, {
			actorId: input.actor.userId,
			actorRole: 'admin',
			action: 'platform-configuration.lexicon_change',
			targetType: 'lexicon_entry',
			targetId: input.id,
			correlationId: input.correlationId
		});
	});
	return Ok({ id: input.id });
}

export async function exportUserData(
	userId: UserId,
	actor: AuthContext,
	db: Database,
	correlationId: string,
	idempotencyKey?: string | null
) {
	actor.requireRole('admin');
	const ledgerKey = idempotencyKey ? `admin.export_user_data:${idempotencyKey}` : null;
	if (ledgerKey) {
		const existing = await db
			.select({ body: idempotencyLedger.body })
			.from(idempotencyLedger)
			.where(eq(idempotencyLedger.key, ledgerKey))
			.limit(1);
		if (existing[0]) {
			return existing[0].body as {
				generatedAt: string;
				userId: UserId;
				slices: Record<string, unknown>;
			};
		}
	}

	const slices = stripForbiddenExportKeys({
		'identity-and-access': await identityExportFor(userId),
		'provider-profile': await providerProfile.exportFor(userId),
		'provider-availability': await providerAvailability.exportFor(userId),
		'direct-messaging': await directMessaging.exportFor(userId),
		'provider-reviews': await providerReviews.exportFor(userId),
		'trust-and-safety': await trustAndSafety.exportFor(userId),
		'listing-billing': await listingBilling.exportFor(userId),
		'user-notifications': await userNotifications.exportFor(userId),
		'media-processing': await mediaProcessing.exportFor(userId)
	});
	const payload = { generatedAt: new Date().toISOString(), userId, slices };
	let replay: typeof payload | null = null;

	await db.transaction(async (tx) => {
		if (ledgerKey) {
			const raced = await tx
				.select({ body: idempotencyLedger.body })
				.from(idempotencyLedger)
				.where(eq(idempotencyLedger.key, ledgerKey))
				.limit(1);
			if (raced[0]) {
				replay = raced[0].body as typeof payload;
				return;
			}
			await tx.insert(idempotencyLedger).values({
				key: ledgerKey,
				status: 200,
				body: payload
			});
		}
		await writeAudit(tx, {
			actorId: actor.userId,
			actorRole: 'admin',
			action: 'admin.export_user_data',
			targetType: 'user',
			targetId: userId,
			correlationId,
			metadata: ledgerKey ? { idempotencyKey } : {}
		});
	});
	return replay ?? payload;
}

export async function countExportAudits(
	db: Database,
	userId: UserId,
	idempotencyKey?: string
): Promise<number> {
	const rows = await db
		.select({ id: auditLog.id })
		.from(auditLog)
		.where(
			and(
				eq(auditLog.action, 'admin.export_user_data'),
				eq(auditLog.targetId, userId),
				idempotencyKey
					? sql`${auditLog.metadata} ->> 'idempotencyKey' = ${idempotencyKey}`
					: sql`true`
			)
		);
	return rows.length;
}

export async function handleConfigChanged(
	payload: { configKey: string },
	db: Database
): Promise<void> {
	if (isConfigKey(payload.configKey)) {
		await refreshConfigKey(db, payload.configKey);
	}
}
