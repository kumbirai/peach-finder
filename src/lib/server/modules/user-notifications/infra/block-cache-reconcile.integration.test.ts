import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { withTestDatabase } from '../../../db/test-harness';
import { seedPlatform, loadConfigCache } from '../../platform-configuration';
import { seedCore, SEED_CORE_PRIMARY_PROFILE_ID } from '../../../../../../scripts/seed-core';
import { asInstant } from '../../../shared/clock';
import { asId, newId } from '../../../shared/ids';
import type { DomainEvent } from '../../../shared/events';
import { blockUser, unblockUser } from '../../trust-and-safety';
import { sendMessageInThread, sendOrHoldMessage } from '../../direct-messaging';
import { users } from '../../identity-and-access/infra/schema';
import { notifBlockCache } from './schema';
import { handleUserBlocked } from './subscriptions';
import { handleMessageSent } from '../index';
import { notificationLog } from './schema';
import type { Database } from '../../../db';
import type { MessageId, ThreadId } from '../../../shared/ids';

function messageSentEvent(
	payload: { threadId: ThreadId; messageId: MessageId; senderId: string },
	occurredAt: string
): DomainEvent<'MessageSent', typeof payload> {
	return {
		eventId: newId<'OutboxEventId'>(),
		eventName: 'MessageSent',
		version: 1,
		occurredAt: asInstant(occurredAt),
		correlationId: `corr-${payload.messageId}`,
		payload
	};
}

async function seedSeeker(db: Database, id: string, displayName: string): Promise<void> {
	await db
		.insert(users)
		.values({
			id,
			displayName,
			email: `${id}@example.com`,
			emailVerifiedAt: new Date('2026-09-01T10:00:00Z'),
			status: 'active'
		})
		.onConflictDoNothing();
}

describe('notif block cache reconcile (PF-05)', () => {
	it('ignores stale block replay after unblock when notifying on a new message', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);

			const seekerId = asId<'UserId'>('01900000-0000-7000-8000-00000000d501');
			const providerOwnerId = asId<'UserId'>('01900000-0000-7000-8000-000000000001');
			await seedSeeker(db, seekerId, 'PF05 Seeker');
			const providerProfileId = asId<'ProviderProfileId'>(SEED_CORE_PRIMARY_PROFILE_ID);
			const now = new Date('2026-09-05T12:00:00Z');

			const sent = await sendOrHoldMessage(db, {
				seekerId,
				providerProfileId,
				body: 'Before block cycle',
				now,
				correlationId: 'corr-pf05-setup'
			});
			if (!sent.ok || sent.value.kind !== 'sent') throw new Error('setup send failed');

			await blockUser(db, {
				blockerId: providerOwnerId,
				blockedId: seekerId,
				now: new Date(now.getTime() + 1000),
				correlationId: 'corr-pf05-block'
			});
			await unblockUser(db, {
				blockerId: providerOwnerId,
				blockedId: seekerId,
				now: new Date(now.getTime() + 2000),
				correlationId: 'corr-pf05-unblock'
			});

			expect(await db.select().from(notifBlockCache)).toHaveLength(0);

			await handleUserBlocked(db, {
				eventId: crypto.randomUUID(),
				eventName: 'UserBlocked',
				occurredAt: new Date(now.getTime() + 500).toISOString(),
				correlationId: 'corr-pf05-stale-block',
				payload: { blockerId: providerOwnerId, blockedId: seekerId }
			} as never);

			expect(await db.select().from(notifBlockCache)).toHaveLength(0);

			const followUp = await sendMessageInThread(db, {
				threadId: sent.value.threadId,
				senderId: seekerId,
				body: 'After unblock',
				now: new Date(now.getTime() + 3000),
				correlationId: 'corr-pf05-follow-up'
			});
			if (!followUp.ok) throw new Error('follow-up send failed');

			await handleMessageSent(
				db,
				messageSentEvent(
					{
						threadId: sent.value.threadId,
						messageId: followUp.value.messageId,
						senderId: seekerId
					},
					new Date(now.getTime() + 3000).toISOString()
				) as never
			);

			const rows = await db
				.select()
				.from(notificationLog)
				.where(eq(notificationLog.userId, providerOwnerId));
			expect(rows.some((row) => row.category === 'new_message')).toBe(true);
		});
	});
});
