import { describe, expect, it } from 'vitest';
import { pendingNotificationSubscriberPairs } from './dev-dispatch';

describe('pendingNotificationSubscriberPairs', () => {
	it('keeps notification subscribers for a mixed moderation event', () => {
		const pairs = pendingNotificationSubscriberPairs({
			ModerationActionTaken: [
				'provider-profile.moderation-effect',
				'user-notifications.moderation-notice',
				'discovery-search.projection-remove'
			]
		});
		expect(pairs).toEqual([
			{
				eventName: 'ModerationActionTaken',
				subscriber: 'user-notifications.moderation-notice'
			}
		]);
	});

	it('returns no pairs when an event has no notification subscriber', () => {
		expect(
			pendingNotificationSubscriberPairs({
				ProviderPublished: ['listing-billing.start-trial']
			})
		).toEqual([]);
	});
});
