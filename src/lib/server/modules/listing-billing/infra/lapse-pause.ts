import { eq, isNull } from 'drizzle-orm';
import type { Database } from '../../../db';
import { writeAudit } from '../../../shared/audit';
import { newId, type ProviderProfileId } from '../../../shared/ids';
import { planLapsePauseSync, type LapsePauseSync } from '../domain/renewal-plan';
import { rearmGrace } from './billing-transitions';
import { lapsePauses, listings } from './schema';

export type LapsePauseView = { startedAt: string } | null;

export async function currentLapsePause(db: Database): Promise<LapsePauseView> {
	const rows = await db.select().from(lapsePauses).where(isNull(lapsePauses.endedAt)).limit(1);
	const open = rows[0];
	return open ? { startedAt: open.startedAt.toISOString() } : null;
}

/**
 * Brings the stored billing-holiday periods in line with the `listing-billing.lapse_paused`
 * setting (FR-MONET-12). Closing a pause re-arms grace, in the same transaction, for every listing
 * still in grace, so the first daily run after the holiday cannot unpublish anyone at once.
 * Idempotent: once in step it does nothing.
 */
export async function syncLapsePause(
	db: Database,
	input: { paused: boolean; now: Date; correlationId: string }
): Promise<{ action: LapsePauseSync; rearmed: number }> {
	return db.transaction(async (tx) => {
		const open = await tx
			.select()
			.from(lapsePauses)
			.where(isNull(lapsePauses.endedAt))
			.for('update');
		const action = planLapsePauseSync({
			configPaused: input.paused,
			hasOpenPause: open.length > 0
		});
		if (action === 'none') return { action, rearmed: 0 };

		if (action === 'open') {
			const id = newId();
			await tx.insert(lapsePauses).values({ id, startedAt: input.now });
			await writeAudit(tx, {
				actorId: null,
				actorRole: 'system',
				action: 'listing-billing.lapse_pause_started',
				targetType: 'lapse_pause',
				targetId: id,
				correlationId: input.correlationId
			});
			return { action, rearmed: 0 };
		}

		const pause = open[0]!;
		await tx.update(lapsePauses).set({ endedAt: input.now }).where(eq(lapsePauses.id, pause.id));
		const inGrace = await tx
			.select({ providerProfileId: listings.providerProfileId })
			.from(listings)
			.where(eq(listings.state, 'grace'));
		let rearmed = 0;
		for (const row of inGrace) {
			const result = await rearmGrace(tx, {
				providerProfileId: row.providerProfileId as ProviderProfileId,
				now: input.now,
				correlationId: input.correlationId
			});
			if (result.applied) rearmed += 1;
		}
		await writeAudit(tx, {
			actorId: null,
			actorRole: 'system',
			action: 'listing-billing.lapse_pause_ended',
			targetType: 'lapse_pause',
			targetId: pause.id,
			metadata: { startedAt: pause.startedAt.toISOString(), rearmed },
			correlationId: input.correlationId
		});
		return { action, rearmed };
	});
}
