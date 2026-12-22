import { describe, expect, it } from 'vitest';
import { notificationOnlyEventNames, pendingNotificationSubscriberPairs } from './dev-dispatch';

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

describe('notificationOnlyEventNames', () => {
	it('keeps only events whose every subscriber is a notification subscriber', () => {
		expect(
			notificationOnlyEventNames({
				ReportFiled: ['user-notifications.report-receipt'],
				UserBlocked: ['direct-messaging.block-cache', 'user-notifications.block-silence'],
				RatingAggregateChanged: ['discovery-search.projection-field'],
				TrialStarted: []
			})
		).toEqual(['ReportFiled']);
	});
});
