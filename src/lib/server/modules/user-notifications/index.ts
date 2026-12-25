import type { UserId } from '../../shared/ids';
import {
	handleAvailabilityExpiryWarned,
	handleAvailabilityWindowChanged,
	isAvailabilityWindowEvent,
	listUnreadInAppNotifications,
	findUnreadInAppNotificationByCategory,
	markAvailabilityRenewalReadForOwner,
	markInAppNotificationsRead,
	dispatchUndispatchedAvailabilityExpiryWarnings,
	type InAppNotificationDto
} from './infra/notification-commands';
import {
	getNotificationPreferences,
	updateNotificationPreferences,
	type NotificationPreferencesDto,
	type PreferenceUpdate
} from './infra/preference-commands';
import {
	handleMessageSent,
	flushDueNotificationBatchWindows,
	forceFlushOpenNotificationBatchWindows
} from './infra/message-sent-handler';
import { handleUserBlocked, handleUserUnblocked } from './infra/subscriptions';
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
	handleListingLapsed,
	dispatchTrialEndingReminders,
	dispatchGraceDunningReminder
} from './infra/event-handlers';
import {
	dispatchUndispatchedNotificationSubscribers,
	catchUpMessageSentNotificationLedger
} from './infra/dev-dispatch';

export {
	handleAvailabilityExpiryWarned,
	handleAvailabilityWindowChanged,
	isAvailabilityWindowEvent,
	handleMessageSent,
	flushDueNotificationBatchWindows,
	forceFlushOpenNotificationBatchWindows,
	listUnreadInAppNotifications,
	findUnreadInAppNotificationByCategory,
	markAvailabilityRenewalReadForOwner,
	markInAppNotificationsRead,
	dispatchUndispatchedAvailabilityExpiryWarnings,
	handleUserBlocked,
	handleUserUnblocked,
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
	handleListingLapsed,
	dispatchTrialEndingReminders,
	dispatchGraceDunningReminder,
	dispatchUndispatchedNotificationSubscribers,
	catchUpMessageSentNotificationLedger,
	getNotificationPreferences,
	updateNotificationPreferences,
	type InAppNotificationDto,
	type NotificationPreferencesDto,
	type PreferenceUpdate
};
export { armFailNextEmailChannel } from './infra/dispatch';

export async function exportFor(
	userId: UserId
): Promise<{ unreadInApp: InAppNotificationDto[]; preferences: NotificationPreferencesDto }> {
	const { getDb } = await import('../../db');
	const db = getDb();
	const [unreadInApp, preferences] = await Promise.all([
		listUnreadInAppNotifications(db, userId, 5),
		getNotificationPreferences(db, userId)
	]);
	return { unreadInApp, preferences };
}
