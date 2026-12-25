import { sql, and, asc, eq, isNull } from 'drizzle-orm';
import type { Database } from '../../../db';
import { EVENT_SUBSCRIBERS } from '../../../shared/event-catalog';
import { asId, type OutboxEventId } from '../../../shared/ids';
import {
	asDomainEvent,
	claimUndispatched,
	markDispatched,
	subscribersFor,
	type UndispatchedOutboxRow
} from '../../../shared/outbox';
import { queryRows } from '../../../shared/sql-result';
import { outbox, processedEvents } from '../../../shared/schema';
import {
	handleAvailabilityExpiryWarned,
	handleAvailabilityWindowChanged,
	isAvailabilityWindowEvent
} from './notification-commands';
import { handleMessageSent } from './message-sent-handler';
import { handleUserBlocked, handleUserUnblocked } from './subscriptions';
import {
	handleUserRegistered,
	handleVerificationDecided,
	handleReviewSubmitted,
	handleReportFiled,
	handleReportResolved,
	handleModerationActionTaken,
	handlePaymentSucceeded,
	handlePaymentFailed,
	handleGraceEntered,
	handleTopUpDueSoon,
	handleCreditChanged,
	handleListingLapsed
} from './event-handlers';

const NOTIF_SUBSCRIBER_PREFIX = 'user-notifications.';

/** Notification subscribers still owe work even after the worker has claimed the outbox row. */
export function pendingNotificationSubscriberPairs(
	catalog: Record<string, readonly string[]> = EVENT_SUBSCRIBERS
): Array<{ eventName: string; subscriber: string }> {
	return Object.entries(catalog).flatMap(([eventName, subscribers]) =>
		subscribers
			.filter((subscriber) => subscriber.startsWith(NOTIF_SUBSCRIBER_PREFIX))
			.map((subscriber) => ({ eventName, subscriber }))
	);
}

function toOutboxRow(row: Record<string, unknown>): UndispatchedOutboxRow {
	return {
		eventId: asId<OutboxEventId['__brand']>(String(row.event_id)),
		eventName: String(row.event_name),
		version: Number(row.version),
		occurredAt: new Date(String(row.occurred_at)),
		correlationId: String(row.correlation_id),
		payload: row.payload,
		publishedAt: new Date(String(row.published_at)),
		attemptCount: Number(row.attempt_count)
	};
}

/**
 * The worker marks an outbox row dispatched as soon as it enqueues subscriber jobs.
 * A dev drain that only claims undispatched rows then cannot deliver the notification
 * while that job is still waiting. Run any notification subscriber that has not processed yet.
 */
async function dispatchClaimedNotificationSubscribers(
	db: Database,
	limit: number
): Promise<number> {
	const pairs = pendingNotificationSubscriberPairs();
	if (pairs.length === 0) return 0;
	const values = sql.join(
		pairs.map((pair) => sql`(${pair.eventName}::text, ${pair.subscriber}::text)`),
		sql`, `
	);
	const result = await db.execute(sql`
		select o.event_id, o.event_name, o.version, o.occurred_at, o.correlation_id,
			o.payload, o.published_at, o.attempt_count
		from shared.outbox o
		where exists (
			select 1
			from (values ${values}) as wanted(event_name, subscriber)
			where wanted.event_name = o.event_name
				and not exists (
					select 1
					from shared.processed_events p
					where p.event_id = o.event_id
						and p.subscriber = wanted.subscriber
				)
		)
		order by o.published_at desc
		limit ${limit}
	`);
	const rows = queryRows(result).map(toOutboxRow);
	let handled = 0;
	for (const row of rows) {
		const notifSubscribers = subscribersFor(row.eventName).filter((name) =>
			name.startsWith(NOTIF_SUBSCRIBER_PREFIX)
		);
		for (const subscriber of notifSubscribers) {
			await dispatchNotificationSubscriber(db, subscriber, row);
		}
		handled += 1;
	}
	return handled;
}

async function dispatchNotificationSubscriber(
	db: Database,
	subscriber: string,
	row: UndispatchedOutboxRow
): Promise<void> {
	const event = asDomainEvent(row) as never;
	if (subscriber === 'user-notifications.welcome' && row.eventName === 'UserRegistered') {
		await handleUserRegistered(db, event);
	}
	if (
		subscriber === 'user-notifications.renewal-prompt' &&
		row.eventName === 'AvailabilityExpiryWarned'
	) {
		await handleAvailabilityExpiryWarned(db, event);
	}
	if (
		subscriber === 'user-notifications.renewal-retire' &&
		isAvailabilityWindowEvent(row.eventName)
	) {
		await handleAvailabilityWindowChanged(db, event);
	}
	if (subscriber === 'user-notifications.new-message' && row.eventName === 'MessageSent') {
		await handleMessageSent(db, event);
	}
	if (
		subscriber === 'user-notifications.verification-outcome' &&
		row.eventName === 'VerificationDecided'
	) {
		await handleVerificationDecided(db, event);
	}
	if (subscriber === 'user-notifications.review-submitted' && row.eventName === 'ReviewSubmitted') {
		await handleReviewSubmitted(db, event);
	}
	if (subscriber === 'user-notifications.report-receipt' && row.eventName === 'ReportFiled') {
		await handleReportFiled(db, event);
	}
	if (subscriber === 'user-notifications.report-resolved' && row.eventName === 'ReportResolved') {
		await handleReportResolved(db, event);
	}
	if (
		subscriber === 'user-notifications.moderation-notice' &&
		row.eventName === 'ModerationActionTaken'
	) {
		await handleModerationActionTaken(db, event);
	}
	if (subscriber === 'user-notifications.billing' && row.eventName === 'PaymentSucceeded') {
		await handlePaymentSucceeded(db, event);
	}
	if (subscriber === 'user-notifications.billing' && row.eventName === 'PaymentFailed') {
		await handlePaymentFailed(db, event);
	}
	if (subscriber === 'user-notifications.dunning' && row.eventName === 'GraceEntered') {
		await handleGraceEntered(db, event);
	}
	if (subscriber === 'user-notifications.top-up-reminder' && row.eventName === 'TopUpDueSoon') {
		await handleTopUpDueSoon(db, event);
	}
	if (subscriber === 'user-notifications.credit-notice' && row.eventName === 'CreditChanged') {
		await handleCreditChanged(db, event);
	}
	if (subscriber === 'user-notifications.lapsed-notice' && row.eventName === 'ListingLapsed') {
		await handleListingLapsed(db, event);
	}
	if (subscriber === 'user-notifications.block-silence' && row.eventName === 'UserBlocked') {
		await handleUserBlocked(db, event);
	}
	if (subscriber === 'user-notifications.unblock-cache' && row.eventName === 'UserUnblocked') {
		await handleUserUnblocked(db, event);
	}
}

const NEW_MESSAGE_SUBSCRIBER = 'user-notifications.new-message';

/** Dev/test helper: mark historical MessageSent rows processed without fan-out. */
export async function catchUpMessageSentNotificationLedger(db: Database): Promise<number> {
	const rows = await db
		.select({ eventId: outbox.eventId })
		.from(outbox)
		.leftJoin(
			processedEvents,
			and(
				eq(processedEvents.eventId, outbox.eventId),
				eq(processedEvents.subscriber, NEW_MESSAGE_SUBSCRIBER)
			)
		)
		.where(and(eq(outbox.eventName, 'MessageSent'), isNull(processedEvents.eventId)));

	if (rows.length === 0) return 0;

	const inserted = await db
		.insert(processedEvents)
		.values(
			rows.map((row) => ({
				eventId: row.eventId,
				subscriber: NEW_MESSAGE_SUBSCRIBER,
				processedAt: new Date()
			}))
		)
		.onConflictDoNothing()
		.returning({ eventId: processedEvents.eventId });

	return inserted.length;
}

async function dispatchRecentMessageSentNotifications(db: Database, limit = 30): Promise<number> {
	const rows = await db
		.select({
			eventId: outbox.eventId,
			eventName: outbox.eventName,
			version: outbox.version,
			occurredAt: outbox.occurredAt,
			correlationId: outbox.correlationId,
			payload: outbox.payload,
			publishedAt: outbox.publishedAt,
			attemptCount: outbox.attemptCount
		})
		.from(outbox)
		.leftJoin(
			processedEvents,
			and(
				eq(processedEvents.eventId, outbox.eventId),
				eq(processedEvents.subscriber, NEW_MESSAGE_SUBSCRIBER)
			)
		)
		.where(and(eq(outbox.eventName, 'MessageSent'), isNull(processedEvents.eventId)))
		.orderBy(asc(outbox.publishedAt))
		.limit(limit);

	let handled = 0;
	for (const row of rows) {
		await handleMessageSent(db, asDomainEvent(row as UndispatchedOutboxRow) as never);
		handled += 1;
	}
	return handled;
}

/**
 * Events whose every subscriber is a notification subscriber. Only these can be fully
 * dispatched here; claiming any other event would spend the worker's attempt budget on
 * subscribers this helper never runs, and the worker would dead-letter it unprocessed.
 */
export function notificationOnlyEventNames(
	catalog: Record<string, readonly string[]> = EVENT_SUBSCRIBERS
): string[] {
	return Object.entries(catalog)
		.filter(
			([, subscribers]) =>
				subscribers.length > 0 &&
				subscribers.every((subscriber) => subscriber.startsWith(NOTIF_SUBSCRIBER_PREFIX))
		)
		.map(([eventName]) => eventName);
}

export async function dispatchUndispatchedNotificationSubscribers(
	db: Database,
	limit = 50
): Promise<number> {
	// Mixed-subscriber events get their notification work here without being claimed.
	await dispatchClaimedNotificationSubscribers(db, limit);
	let totalHandled = await dispatchRecentMessageSentNotifications(db, limit);

	const notificationOnlyEvents = notificationOnlyEventNames();
	if (notificationOnlyEvents.length === 0) return totalHandled;

	for (let round = 0; round < 10; round++) {
		const rows = await claimUndispatched(db, limit, notificationOnlyEvents);
		if (rows.length === 0) break;

		for (const row of rows) {
			for (const subscriber of subscribersFor(row.eventName)) {
				await dispatchNotificationSubscriber(db, subscriber, row);
			}
			await markDispatched(db, row.eventId);
		}

		totalHandled += rows.length;
	}

	return totalHandled;
}
