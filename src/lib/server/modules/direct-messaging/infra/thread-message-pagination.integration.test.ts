import { describe, expect, it } from 'vitest';
import { withTestDatabase } from '../../../db/test-harness';
import { seedPlatform, loadConfigCache } from '../../platform-configuration';
import { seedCore, SEED_CORE_PRIMARY_PROFILE_ID } from '../../../../../../scripts/seed-core';
import { asId } from '../../../shared/ids';
import { sendOrHoldMessage } from '../index';
import { listThreadMessages } from './messaging-queries';
import type { Database } from '../../../db';
import { users } from '../../identity-and-access/infra/schema';

async function seedVerifiedSeeker(db: Database, id: string, displayName: string): Promise<void> {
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

describe('US-MSG thread message pagination', () => {
	it('TC-MSG-07a: anchor latest returns the newest page and an older cursor', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);

			const seekerId = asId<'UserId'>('01900000-0000-7000-8000-000000009902');
			await seedVerifiedSeeker(db, seekerId, 'Pagination Seeker');
			const providerProfileId = asId<'ProviderProfileId'>(SEED_CORE_PRIMARY_PROFILE_ID);

			const messageCount = 35;
			let threadId: string | null = null;
			for (let index = 0; index < messageCount; index++) {
				const now = new Date(`2026-09-05T12:${String(index).padStart(2, '0')}:00.000Z`);
				const sent = await sendOrHoldMessage(db, {
					seekerId,
					providerProfileId,
					body: `Pagination message ${index}`,
					now,
					correlationId: crypto.randomUUID()
				});
				expect(sent.ok, JSON.stringify(sent)).toBe(true);
				if (sent.ok && sent.value.kind === 'sent') {
					threadId = sent.value.threadId;
				}
			}
			expect(threadId).toBeTruthy();

			const listed = await listThreadMessages(db, asId<'ThreadId'>(threadId!), seekerId, {
				anchor: 'latest',
				limit: 30
			});
			expect(listed.ok).toBe(true);
			if (!listed.ok) return;

			expect(listed.value.messages).toHaveLength(30);
			expect(listed.value.messages[0]?.body).toBe('Pagination message 5');
			expect(listed.value.messages[29]?.body).toBe('Pagination message 34');
			expect(listed.value.olderCursor).toBeTruthy();
			expect(listed.value.nextCursor).toBeNull();

			const older = await listThreadMessages(db, asId<'ThreadId'>(threadId!), seekerId, {
				anchor: 'before',
				before: listed.value.olderCursor!,
				limit: 30
			});
			expect(older.ok).toBe(true);
			if (!older.ok) return;
			expect(older.value.messages.map((m) => m.body)).toEqual([
				'Pagination message 0',
				'Pagination message 1',
				'Pagination message 2',
				'Pagination message 3',
				'Pagination message 4'
			]);
			expect(older.value.olderCursor).toBeNull();
		});
	});
});
