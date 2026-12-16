import { describe, expect, it } from 'vitest';
import { withTestDatabase } from '../../db/test-harness';
import { seedPlatform, loadConfigCache } from '../platform-configuration';
import { seedCore } from '../../../../../scripts/seed-core';
import { asId, newId } from '../../shared/ids';
import { findUnreadInAppNotificationByCategory, listUnreadInAppNotifications } from './index';
import { notificationLog } from './infra/schema';

const PROVIDER_OWNER_ID = asId<'UserId'>('01900000-0000-7000-8000-000000000001');

describe('US-BILL-01 trial-ending dashboard surfacing', () => {
	it('loads billing_trial_ending even when newer unread notifications crowd the feed', async () => {
		await withTestDatabase(async (db) => {
			await seedPlatform(db);
			await loadConfigCache(db);
			await seedCore(db);

			const base = new Date('2026-09-05T10:00:00Z');
			for (let i = 0; i < 6; i++) {
				await db.insert(notificationLog).values({
					id: newId(),
					userId: PROVIDER_OWNER_ID,
					category: 'new_message',
					channel: 'in_app',
					status: 'sent',
					title: 'New message',
					body: 'Hello',
					deepLinkPath: '/messages',
					relatedEntityType: null,
					relatedEntityId: null,
					readAt: null,
					dispatchedAt: new Date(base.getTime() + i * 60_000),
					createdAt: new Date(base.getTime() + i * 60_000),
					correlationId: `crowd-${i}`
				});
			}

			const trialId = newId();
			const trialCreated = new Date('2026-09-04T10:00:00Z');
			await db.insert(notificationLog).values({
				id: trialId,
				userId: PROVIDER_OWNER_ID,
				category: 'billing_trial_ending',
				channel: 'in_app',
				status: 'sent',
				title: 'Free trial ending soon',
				body: 'Add a payment method.',
				deepLinkPath: '/provider/billing',
				relatedEntityType: 'subscription',
				relatedEntityId: null,
				readAt: null,
				dispatchedAt: trialCreated,
				createdAt: trialCreated,
				correlationId: 'trial-ending-crowd-test'
			});

			const recent = await listUnreadInAppNotifications(db, PROVIDER_OWNER_ID, 5);
			expect(recent.some((n) => n.category === 'billing_trial_ending')).toBe(false);

			const trial = await findUnreadInAppNotificationByCategory(
				db,
				PROVIDER_OWNER_ID,
				'billing_trial_ending'
			);
			expect(trial?.id).toBe(trialId);
			expect(trial?.title).toMatch(/trial ending/i);
		});
	});
});
