import { and, eq } from 'drizzle-orm';
import type { Database } from '../../../db';
import { getProfileOwnerIdDb } from '../../provider-profile';
import { getPhotoOwner } from '../../media-processing';
import { getReviewModerationContext, getReviewRecipientContext } from '../../provider-reviews';
import { listTrialEndingListings } from '../../listing-billing';
import { getReportReporterId } from '../../trust-and-safety';
import type { DomainEvent } from '../../../shared/events';
import { type ProviderProfileId, type ReviewId, type UserId } from '../../../shared/ids';
import { markProcessed } from '../../../shared/outbox';
import {
	billingCreditAddedCopy,
	billingDeepLinkPath,
	billingGraceReminderCopy,
	billingGraceStartedCopy,
	billingPaymentCopy,
	billingTopUpDueCopy,
	billingTrialEndingCopy,
	billingUnpublishedCopy,
	type BillingGraceReason,
	type BillingLineItem,
	moderationDeepLinkPath,
	moderationOutcomeCopy,
	profileDeepLinkPath,
	reportReceiptCopy,
	reportResolutionCopy,
	reviewDeepLinkPath,
	reviewReceivedCopy,
	verificationDeepLinkPath,
	verificationOutcomeCopy,
	welcomeDeepLinkPath
} from '../domain/notification-routing';
import { recordNotification } from './dispatch';
import { notificationLog } from './schema';
import { formatBillingDate } from '../../../../format-datetime';
import { formatRand } from '../../../../format-rand';
import { getConfig } from '../../platform-configuration';

type HandlerContext = {
	db: Database;
	event: DomainEvent;
	subscriber: string;
};

async function withIdempotentDispatch(
	ctx: HandlerContext,
	work: (tx: import('../../../db').Transaction, now: Date) => Promise<void>
): Promise<void> {
	await ctx.db.transaction(async (tx) => {
		const inserted = await markProcessed(tx, ctx.event.eventId, ctx.subscriber);
		if (!inserted) return;
		await work(tx, new Date(ctx.event.occurredAt));
	});
}

export async function handleUserRegistered(
	db: Database,
	event: DomainEvent<'UserRegistered', { userId: string; registrationIntent: string }>
): Promise<void> {
	await withIdempotentDispatch(
		{ db, event, subscriber: 'user-notifications.welcome' },
		async (tx, now) => {
			await recordNotification(tx, {
				userId: event.payload.userId as UserId,
				category: 'account_welcome',
				channels: ['email'],
				title: 'Welcome to Peach Finder',
				body: 'Your account is ready. Browse available therapists or finish setting up your provider profile.',
				deepLinkPath: welcomeDeepLinkPath(event.payload.registrationIntent),
				relatedEntityType: 'user',
				relatedEntityId: event.payload.userId,
				correlationId: event.correlationId,
				now
			});
		}
	);
}

export async function handleVerificationDecided(
	db: Database,
	event: DomainEvent<
		'VerificationDecided',
		{ verificationCaseId: string; providerProfileId: string; decision: string }
	>
): Promise<void> {
	await withIdempotentDispatch(
		{ db, event, subscriber: 'user-notifications.verification-outcome' },
		async (tx, now) => {
			const ownerId = await getProfileOwnerIdDb(
				tx,
				event.payload.providerProfileId as ProviderProfileId
			);
			if (!ownerId) return;

			const copy = verificationOutcomeCopy(event.payload.decision);
			await recordNotification(tx, {
				userId: ownerId,
				category: 'identity_outcome',
				channels: ['email', 'in_app'],
				title: copy.title,
				body: copy.body,
				deepLinkPath: verificationDeepLinkPath(event.payload.decision),
				relatedEntityType: 'verification_case',
				relatedEntityId: event.payload.verificationCaseId,
				correlationId: event.correlationId,
				now
			});
		}
	);
}

export async function handleReviewSubmitted(
	db: Database,
	event: DomainEvent<
		'ReviewSubmitted',
		{ reviewId: string; providerProfileId: string; rating: number }
	>
): Promise<void> {
	await withIdempotentDispatch(
		{ db, event, subscriber: 'user-notifications.review-submitted' },
		async (tx, now) => {
			const ownerId = await getProfileOwnerIdDb(
				tx,
				event.payload.providerProfileId as ProviderProfileId
			);
			if (!ownerId) return;

			const review = await getReviewRecipientContext(tx, event.payload.reviewId as ReviewId);
			const reviewerId = review?.reviewerId as UserId | undefined;
			if (!reviewerId) return;

			const reviewCopy = reviewReceivedCopy(event.payload.rating);
			await recordNotification(tx, {
				userId: ownerId,
				category: 'review_received',
				channels: ['email', 'in_app'],
				title: reviewCopy.title,
				body: reviewCopy.body,
				deepLinkPath: reviewDeepLinkPath(),
				relatedEntityType: 'review',
				relatedEntityId: event.payload.reviewId,
				correlationId: event.correlationId,
				now,
				actorUserId: reviewerId
			});
		}
	);
}

export async function handleReportFiled(
	db: Database,
	event: DomainEvent<
		'ReportFiled',
		{ reportId: string; reporterId: string; targetType: string; targetId: string }
	>
): Promise<void> {
	await withIdempotentDispatch(
		{ db, event, subscriber: 'user-notifications.report-receipt' },
		async (tx, now) => {
			const receiptCopy = reportReceiptCopy();
			await recordNotification(tx, {
				userId: event.payload.reporterId as UserId,
				category: 'report_receipt',
				channels: ['in_app'],
				title: receiptCopy.title,
				body: receiptCopy.body,
				deepLinkPath: profileDeepLinkPath(),
				relatedEntityType: 'report',
				relatedEntityId: event.payload.reportId,
				correlationId: event.correlationId,
				now
			});
		}
	);
}

export async function handleReportResolved(
	db: Database,
	event: DomainEvent<'ReportResolved', { reportId: string; resolution: string }>
): Promise<void> {
	await withIdempotentDispatch(
		{ db, event, subscriber: 'user-notifications.report-resolved' },
		async (tx, now) => {
			const reporterId = await getReportReporterId(tx, event.payload.reportId as never);
			if (!reporterId) return;

			const acted = event.payload.resolution === 'acted';
			const resolutionCopy = reportResolutionCopy(acted);
			await recordNotification(tx, {
				userId: reporterId,
				category: 'report_resolution',
				channels: ['in_app'],
				title: resolutionCopy.title,
				body: resolutionCopy.body,
				deepLinkPath: profileDeepLinkPath(),
				relatedEntityType: 'report',
				relatedEntityId: event.payload.reportId,
				correlationId: event.correlationId,
				now
			});
		}
	);
}

export async function handleModerationActionTaken(
	db: Database,
	event: DomainEvent<
		'ModerationActionTaken',
		{
			moderationActionId: string;
			targetType: string;
			targetId: string;
			action: string;
			reason?: string;
		}
	>
): Promise<void> {
	await withIdempotentDispatch(
		{ db, event, subscriber: 'user-notifications.moderation-notice' },
		async (tx, now) => {
			let userId: UserId | null = null;
			if (event.payload.targetType === 'provider_profile') {
				userId = await getProfileOwnerIdDb(tx, event.payload.targetId as ProviderProfileId);
			} else if (event.payload.targetType === 'user') {
				userId = event.payload.targetId as UserId;
			} else if (event.payload.targetType === 'photo') {
				userId = await getPhotoOwner(tx, event.payload.targetId as never);
			} else if (event.payload.targetType === 'review') {
				const review = await getReviewModerationContext(tx, event.payload.targetId as ReviewId);
				const profileId = review?.providerProfileId;
				if (profileId) {
					userId = await getProfileOwnerIdDb(tx, profileId as ProviderProfileId);
				}
			}
			if (!userId) return;

			const copy = moderationOutcomeCopy(event.payload.action, event.payload.reason);
			await recordNotification(tx, {
				userId,
				category: 'moderation_outcome',
				channels: ['email', 'in_app'],
				title: copy.title,
				body: copy.body,
				deepLinkPath: moderationDeepLinkPath(event.payload.action),
				relatedEntityType: event.payload.targetType,
				relatedEntityId: event.payload.targetId,
				correlationId: event.correlationId,
				now
			});
		}
	);
}

async function notifyBillingOwner(
	tx: import('../../../db').Transaction,
	providerProfileId: string,
	category: string,
	channels: readonly ('in_app' | 'email')[],
	title: string,
	body: string,
	deepLinkPath: string,
	relatedEntityType: string,
	relatedEntityId: string,
	correlationId: string,
	now: Date
): Promise<void> {
	const ownerId = await getProfileOwnerIdDb(tx, providerProfileId as ProviderProfileId);
	if (!ownerId) return;
	await recordNotification(tx, {
		userId: ownerId,
		category,
		channels,
		title,
		body,
		deepLinkPath,
		relatedEntityType,
		relatedEntityId,
		correlationId,
		now
	});
}

type Money = { cents: number; currency: 'ZAR' };

export async function handlePaymentSucceeded(
	db: Database,
	event: DomainEvent<
		'PaymentSucceeded',
		{ subscriptionId: string; invoiceId: string; amount: Money; lineItem?: BillingLineItem }
	>
): Promise<void> {
	await notifyPaymentOutcome(db, event, true);
}

export async function handlePaymentFailed(
	db: Database,
	event: DomainEvent<
		'PaymentFailed',
		{ subscriptionId: string; invoiceId: string; amount: Money; lineItem?: BillingLineItem }
	>
): Promise<void> {
	await notifyPaymentOutcome(db, event, false);
}

async function notifyPaymentOutcome(
	db: Database,
	event: DomainEvent<
		'PaymentSucceeded' | 'PaymentFailed',
		{ subscriptionId: string; lineItem?: BillingLineItem }
	>,
	succeeded: boolean
): Promise<void> {
	await withIdempotentDispatch(
		{ db, event, subscriber: 'user-notifications.billing' },
		async (tx, now) => {
			const profileId = event.payload.subscriptionId as ProviderProfileId;
			if (!profileId) return;
			// Events recorded before line items were added are always listing payments.
			const copy = billingPaymentCopy({ succeeded, lineItem: event.payload.lineItem ?? 'listing' });
			await notifyBillingOwner(
				tx,
				profileId,
				'billing_payment',
				['email', 'in_app'],
				copy.title,
				copy.body,
				billingDeepLinkPath(),
				'subscription',
				event.payload.subscriptionId,
				event.correlationId,
				now
			);
		}
	);
}

export async function handleGraceEntered(
	db: Database,
	event: DomainEvent<
		'GraceEntered',
		{ subscriptionId: string; graceEndsAt: string; reason?: BillingGraceReason }
	>
): Promise<void> {
	await withIdempotentDispatch(
		{ db, event, subscriber: 'user-notifications.dunning' },
		async (tx, now) => {
			const profileId = event.payload.subscriptionId as ProviderProfileId;
			if (!profileId) return;
			const graceLabel = formatBillingDate(
				event.payload.graceEndsAt,
				getConfig('platform-configuration.operating_timezone')
			);
			// Events recorded before reasons were added came from a failed or missing payment.
			const graceCopy = billingGraceStartedCopy(
				graceLabel,
				event.payload.reason ?? 'payment_failed'
			);
			await notifyBillingOwner(
				tx,
				profileId,
				'billing_grace',
				['email', 'in_app'],
				graceCopy.title,
				graceCopy.body,
				billingDeepLinkPath(),
				'subscription',
				event.payload.subscriptionId,
				event.correlationId,
				now
			);
		}
	);
}

export async function handleTopUpDueSoon(
	db: Database,
	event: DomainEvent<
		'TopUpDueSoon',
		{ subscriptionId: string; providerProfileId: string; lineItem: BillingLineItem; dueAt: string }
	>
): Promise<void> {
	await withIdempotentDispatch(
		{ db, event, subscriber: 'user-notifications.top-up-reminder' },
		async (tx, now) => {
			const dueLabel = formatBillingDate(
				event.payload.dueAt,
				getConfig('platform-configuration.operating_timezone')
			);
			const copy = billingTopUpDueCopy({ lineItem: event.payload.lineItem, dueLabel });
			await notifyBillingOwner(
				tx,
				event.payload.providerProfileId,
				'billing_top_up_due',
				['email', 'in_app'],
				copy.title,
				copy.body,
				billingDeepLinkPath(),
				'subscription',
				event.payload.subscriptionId,
				event.correlationId,
				now
			);
		}
	);
}

const INCOMING_CREDIT_REASONS = new Set(['overpayment', 'unapplied_payment', 'refunded_to_credit']);

/** Tells the provider when money became account credit; spending credit is shown on the receipt. */
export async function handleCreditChanged(
	db: Database,
	event: DomainEvent<
		'CreditChanged',
		{ subscriptionId: string; balance: Money; change: Money; reason: string }
	>
): Promise<void> {
	await withIdempotentDispatch(
		{ db, event, subscriber: 'user-notifications.credit-notice' },
		async (tx, now) => {
			if (!INCOMING_CREDIT_REASONS.has(event.payload.reason)) return;
			const copy = billingCreditAddedCopy({
				amountLabel: formatRand(event.payload.change.cents),
				balanceLabel: formatRand(event.payload.balance.cents)
			});
			await notifyBillingOwner(
				tx,
				event.payload.subscriptionId,
				'billing_payment',
				['email', 'in_app'],
				copy.title,
				copy.body,
				billingDeepLinkPath(),
				'subscription',
				event.payload.subscriptionId,
				event.correlationId,
				now
			);
		}
	);
}

export async function handleListingLapsed(
	db: Database,
	event: DomainEvent<'ListingLapsed', { subscriptionId: string; providerProfileId: string }>
): Promise<void> {
	await withIdempotentDispatch(
		{ db, event, subscriber: 'user-notifications.lapsed-notice' },
		async (tx, now) => {
			const unpublishedCopy = billingUnpublishedCopy();
			await notifyBillingOwner(
				tx,
				event.payload.providerProfileId,
				'billing_unpublished',
				['email', 'in_app'],
				unpublishedCopy.title,
				unpublishedCopy.body,
				billingDeepLinkPath(),
				'subscription',
				event.payload.subscriptionId,
				event.correlationId,
				now
			);
		}
	);
}

export async function dispatchTrialEndingReminders(db: Database, now: Date): Promise<number> {
	const reminderDays = 3;
	const horizon = new Date(now);
	horizon.setUTCDate(horizon.getUTCDate() + reminderDays);

	const dueRows = await listTrialEndingListings(db);

	let sent = 0;
	for (const row of dueRows) {
		if (!row.trialEndsAt || row.trialEndsAt > horizon || row.trialEndsAt <= now) {
			continue;
		}
		const ownerId = await getProfileOwnerIdDb(db, row.providerProfileId as ProviderProfileId);
		if (!ownerId) continue;

		const correlationId = `trial-ending-${row.providerProfileId}-${row.trialEndsAt.toISOString()}`;
		const existing = await db
			.select({ id: notificationLog.id })
			.from(notificationLog)
			.where(
				and(
					eq(notificationLog.correlationId, correlationId),
					eq(notificationLog.category, 'billing_trial_ending')
				)
			)
			.limit(1);
		if (existing.length > 0) continue;

		const endsLabel = formatBillingDate(
			row.trialEndsAt,
			getConfig('platform-configuration.operating_timezone')
		);
		const trialCopy = billingTrialEndingCopy(endsLabel);
		await db.transaction(async (tx) => {
			await recordNotification(tx, {
				userId: ownerId,
				category: 'billing_trial_ending',
				channels: ['email', 'in_app'],
				title: trialCopy.title,
				body: trialCopy.body,
				deepLinkPath: billingDeepLinkPath(),
				relatedEntityType: 'subscription',
				relatedEntityId: row.providerProfileId,
				correlationId,
				now
			});
		});
		sent += 1;
	}
	return sent;
}

export async function dispatchGraceDunningReminder(
	db: Database,
	input: {
		providerProfileId: ProviderProfileId;
		graceEndsAt: Date;
		dayInGrace: number;
		renewalMode: 'card' | 'prepaid';
		correlationId: string;
		now: Date;
	}
): Promise<void> {
	const graceLabel = formatBillingDate(
		input.graceEndsAt,
		getConfig('platform-configuration.operating_timezone')
	);
	const graceCopy = billingGraceReminderCopy({
		graceLabel,
		dayInGrace: input.dayInGrace,
		renewalMode: input.renewalMode
	});
	await db.transaction(async (tx) => {
		await notifyBillingOwner(
			tx,
			input.providerProfileId,
			'billing_grace',
			['email', 'in_app'],
			graceCopy.title,
			graceCopy.body,
			billingDeepLinkPath(),
			'subscription',
			input.providerProfileId,
			`${input.correlationId}-dunning-${input.graceEndsAt.toISOString()}-${input.dayInGrace}`,
			input.now
		);
	});
}
