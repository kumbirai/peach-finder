import { and, eq, isNull, asc, desc, sql } from 'drizzle-orm';
import type { Database, Transaction } from '../../../db';
import { publish } from '../../../shared/outbox';
import {
	newId,
	type MessageId,
	type ProviderProfileId,
	type ThreadId,
	type UserId
} from '../../../shared/ids';
import { Err, Ok, type Result, type UseCaseError } from '../../../shared/result';
import { asInstant } from '../../../shared/clock';
import type { DomainEvent } from '../../../shared/events';
import { isEmailVerified } from '../../identity-and-access';
import {
	getOwnedProfileIdDb,
	getProfileOwnerDisplayName,
	loadPrimarySharePhotoUrl,
	getProfileOwnerIdDb
} from '../../provider-profile';
import { isBlockedBetween } from './block-cache';
import { messages, pendingMessages, threads } from './schema';
import { resolveThreadAccess } from './thread-access';
import { upsertPresenceHeartbeat } from './presence-heartbeat';
import { countUnreadInThread } from './unread-queries';
import { isUniqueConstraintViolation } from '../../../shared/unique-constraint';

const MAX_BODY_LENGTH = 4000;

const messagingNotFoundError = (): UseCaseError => ({
	kind: 'not_found',
	resource: 'thread'
});

async function isMessagingBlockedForSeekerProvider(
	db: Database | Transaction,
	seekerId: UserId,
	providerProfileId: ProviderProfileId
): Promise<boolean> {
	const ownerId = await getProfileOwnerIdDb(db, providerProfileId);
	if (!ownerId) return true;
	return isBlockedBetween(db, seekerId, ownerId);
}

export async function canSeekerMessageProvider(
	db: Database,
	seekerId: UserId,
	providerProfileId: ProviderProfileId
): Promise<boolean> {
	const ownerId = await getProfileOwnerIdDb(db, providerProfileId);
	if (!ownerId) return false;
	return !(await isBlockedBetween(db, seekerId, ownerId));
}

export function validateMessageBody(body: string): string | null {
	const trimmed = body.trim();
	if (!trimmed) return 'Message cannot be empty.';
	if (trimmed.length > MAX_BODY_LENGTH)
		return `Message must be at most ${MAX_BODY_LENGTH} characters.`;
	return null;
}

export type SendOrHoldResult =
	| { kind: 'sent'; threadId: ThreadId; messageId: MessageId }
	| { kind: 'held'; pendingId: string }
	| { kind: 'email_not_verified' };

export async function sendOrHoldMessage(
	db: Database | Transaction,
	input: {
		seekerId: UserId;
		providerProfileId: ProviderProfileId;
		body: string;
		now: Date;
		correlationId: string;
	}
): Promise<Result<SendOrHoldResult, UseCaseError>> {
	const bodyErr = validateMessageBody(input.body);
	if (bodyErr) {
		return Err({ kind: 'validation_failed', issues: [{ path: 'body', message: bodyErr }] });
	}

	const ownerId = await getProfileOwnerIdDb(db, input.providerProfileId);
	if (!ownerId) return Err(messagingNotFoundError());
	if (await isBlockedBetween(db, input.seekerId, ownerId)) {
		return Err(messagingNotFoundError());
	}

	const verified = await isEmailVerified(db, input.seekerId);
	if (!verified) {
		const body = input.body.trim();
		const existingPending = await db
			.select({ id: pendingMessages.id })
			.from(pendingMessages)
			.where(
				and(
					eq(pendingMessages.seekerId, input.seekerId),
					eq(pendingMessages.providerProfileId, input.providerProfileId),
					isNull(pendingMessages.releasedAt)
				)
			)
			.limit(1);

		const pendingRow = existingPending[0];
		if (pendingRow) {
			await db.update(pendingMessages).set({ body }).where(eq(pendingMessages.id, pendingRow.id));
			return Ok({ kind: 'held', pendingId: pendingRow.id });
		}

		const pendingId = newId();
		await db.insert(pendingMessages).values({
			id: pendingId,
			seekerId: input.seekerId,
			providerProfileId: input.providerProfileId,
			body
		});
		return Ok({ kind: 'held', pendingId });
	}

	const sent = await sendMessageInTransaction(db, input);
	if (!sent.ok) return sent;
	return Ok({ kind: 'sent', threadId: sent.value.threadId, messageId: sent.value.messageId });
}

async function sendMessageInTransaction(
	db: Database | Transaction,
	input: {
		seekerId: UserId;
		providerProfileId: ProviderProfileId;
		body: string;
		now: Date;
		correlationId: string;
	},
	uniqueRetry = 0
): Promise<Result<{ threadId: ThreadId; messageId: MessageId }, UseCaseError>> {
	const body = input.body.trim();
	let threadId: ThreadId;
	let createdThread = false;

	const existing = await db
		.select({ id: threads.id })
		.from(threads)
		.where(
			and(
				eq(threads.seekerId, input.seekerId),
				eq(threads.providerProfileId, input.providerProfileId)
			)
		)
		.limit(1);

	if (existing[0]) {
		threadId = existing[0].id as ThreadId;
	} else {
		threadId = newId<'ThreadId'>();
		createdThread = true;
	}

	const messageId = newId<'MessageId'>();

	try {
		await db.transaction(async (tx) => {
			if (createdThread) {
				await tx.insert(threads).values({
					id: threadId,
					seekerId: input.seekerId,
					providerProfileId: input.providerProfileId,
					createdAt: input.now,
					lastActivityAt: input.now
				});
				const threadEvent: DomainEvent<
					'ThreadCreated',
					{ threadId: string; seekerId: string; providerProfileId: string }
				> = {
					eventId: newId<'OutboxEventId'>(),
					eventName: 'ThreadCreated',
					version: 1,
					occurredAt: asInstant(input.now.toISOString()),
					correlationId: input.correlationId,
					payload: {
						threadId,
						seekerId: input.seekerId,
						providerProfileId: input.providerProfileId
					}
				};
				await publish(tx, threadEvent);
			} else {
				await tx.update(threads).set({ lastActivityAt: input.now }).where(eq(threads.id, threadId));
			}

			await tx.insert(messages).values({
				id: messageId,
				threadId,
				senderId: input.seekerId,
				body,
				sentAt: input.now
			});

			const msgEvent: DomainEvent<
				'MessageSent',
				{ threadId: string; messageId: string; senderId: string }
			> = {
				eventId: newId<'OutboxEventId'>(),
				eventName: 'MessageSent',
				version: 1,
				occurredAt: asInstant(input.now.toISOString()),
				correlationId: input.correlationId,
				payload: { threadId, messageId, senderId: input.seekerId }
			};
			await publish(tx, msgEvent);
		});
	} catch (error) {
		if (createdThread && uniqueRetry < 2 && isUniqueConstraintViolation(error)) {
			return sendMessageInTransaction(db, input, uniqueRetry + 1);
		}
		throw error;
	}

	return Ok({ threadId, messageId });
}

export async function sendMessageInThread(
	db: Database,
	input: {
		threadId: ThreadId;
		senderId: UserId;
		body: string;
		now: Date;
		correlationId: string;
	}
): Promise<
	Result<{ threadId: ThreadId; messageId: MessageId; recipientId: UserId }, UseCaseError>
> {
	const bodyErr = validateMessageBody(input.body);
	if (bodyErr) {
		return Err({ kind: 'validation_failed', issues: [{ path: 'body', message: bodyErr }] });
	}

	const access = await resolveThreadAccess(db, input.threadId, input.senderId);
	if (!access.ok) return access;

	const body = input.body.trim();
	const messageId = newId<'MessageId'>();
	const recipientId = access.value.counterpartUserId;

	await db.transaction(async (tx) => {
		await tx
			.update(threads)
			.set({ lastActivityAt: input.now })
			.where(eq(threads.id, input.threadId));

		await tx.insert(messages).values({
			id: messageId,
			threadId: input.threadId,
			senderId: input.senderId,
			body,
			sentAt: input.now
		});

		const msgEvent: DomainEvent<
			'MessageSent',
			{ threadId: string; messageId: string; senderId: string }
		> = {
			eventId: newId<'OutboxEventId'>(),
			eventName: 'MessageSent',
			version: 1,
			occurredAt: asInstant(input.now.toISOString()),
			correlationId: input.correlationId,
			payload: {
				threadId: input.threadId,
				messageId,
				senderId: input.senderId
			}
		};
		await publish(tx, msgEvent);
	});

	await upsertPresenceHeartbeat(db, input.senderId, input.now);

	return Ok({
		threadId: input.threadId,
		messageId,
		recipientId
	});
}

export async function releaseHeldMessagesForUser(
	db: Database | Transaction,
	userId: UserId,
	now: Date,
	correlationId: string
): Promise<number> {
	const held = await db
		.select()
		.from(pendingMessages)
		.where(and(eq(pendingMessages.seekerId, userId), isNull(pendingMessages.releasedAt)));

	let released = 0;
	for (const row of held) {
		const result = await sendMessageInTransaction(db, {
			seekerId: userId,
			providerProfileId: row.providerProfileId as ProviderProfileId,
			body: row.body,
			now,
			correlationId
		});
		if (result.ok) {
			await db
				.update(pendingMessages)
				.set({ releasedAt: now })
				.where(eq(pendingMessages.id, row.id));
			released++;
		}
	}
	return released;
}

export async function getThreadForSeekerProvider(
	db: Database,
	seekerId: UserId,
	providerProfileId: ProviderProfileId
): Promise<{
	threadId: ThreadId;
	messages: Array<{
		id: string;
		body: string;
		sentAt: Date;
		senderId: string;
		deliveredAt: Date | null;
		readAt: Date | null;
	}>;
} | null> {
	if (await isMessagingBlockedForSeekerProvider(db, seekerId, providerProfileId)) {
		return null;
	}

	const threadRows = await db
		.select({ id: threads.id })
		.from(threads)
		.where(and(eq(threads.seekerId, seekerId), eq(threads.providerProfileId, providerProfileId)))
		.limit(1);

	const thread = threadRows[0];
	if (!thread) return null;

	const msgRows = await db
		.select({
			id: messages.id,
			body: messages.body,
			sentAt: messages.sentAt,
			senderId: messages.senderId,
			deliveredAt: messages.deliveredAt,
			readAt: messages.readAt
		})
		.from(messages)
		.where(eq(messages.threadId, thread.id))
		.orderBy(asc(messages.sentAt));

	return {
		threadId: thread.id as ThreadId,
		messages: msgRows
	};
}

export async function getPendingForSeekerProvider(
	db: Database,
	seekerId: UserId,
	providerProfileId: ProviderProfileId
): Promise<{ body: string } | null> {
	if (await isMessagingBlockedForSeekerProvider(db, seekerId, providerProfileId)) {
		return null;
	}

	const rows = await db
		.select({ body: pendingMessages.body })
		.from(pendingMessages)
		.where(
			and(
				eq(pendingMessages.seekerId, seekerId),
				eq(pendingMessages.providerProfileId, providerProfileId),
				isNull(pendingMessages.releasedAt)
			)
		)
		.limit(1);
	return rows[0] ?? null;
}

export type ThreadSummary = {
	threadId: ThreadId;
	counterpartName: string;
	/** The provider's primary photo in a seeker's inbox; seekers have no photo (M-19). */
	counterpartPhotoUrl: string | null;
	lastMessagePreview: string;
	lastMessageFromViewer: boolean;
	lastActivityAt: Date;
	unreadCount: number;
};

async function latestMessagePreview(
	db: Database,
	threadId: string
): Promise<{ body: string; senderId: string; sentAt: Date } | null> {
	const rows = await db
		.select({ body: messages.body, senderId: messages.senderId, sentAt: messages.sentAt })
		.from(messages)
		.where(eq(messages.threadId, threadId))
		.orderBy(desc(messages.sentAt))
		.limit(1);
	return rows[0] ?? null;
}

export async function listSeekerThreads(db: Database, seekerId: UserId): Promise<ThreadSummary[]> {
	const threadRows = await db
		.select({
			id: threads.id,
			providerProfileId: threads.providerProfileId,
			lastActivityAt: threads.lastActivityAt
		})
		.from(threads)
		.where(eq(threads.seekerId, seekerId))
		.orderBy(desc(threads.lastActivityAt));

	const summaries: ThreadSummary[] = [];
	for (const row of threadRows) {
		const preview = await latestMessagePreview(db, row.id);
		const providerProfileId = row.providerProfileId as ProviderProfileId;
		const [name, photoUrl] = await Promise.all([
			getProfileOwnerDisplayName(db, providerProfileId),
			loadPrimarySharePhotoUrl(db, providerProfileId)
		]);
		const threadId = row.id as ThreadId;
		const unreadCount = await countUnreadInThread(db, threadId, seekerId);
		summaries.push({
			threadId,
			counterpartName: name,
			counterpartPhotoUrl: photoUrl,
			lastMessagePreview: preview?.body ?? '',
			lastMessageFromViewer: preview?.senderId === seekerId,
			lastActivityAt: row.lastActivityAt,
			unreadCount
		});
	}
	return summaries;
}

export async function listProviderInbox(
	db: Database,
	ownerId: UserId,
	options: { limit?: number; offset?: number; unreadOnly?: boolean; search?: string } = {}
): Promise<ThreadSummary[]> {
	const profileId = await getOwnedProfileIdDb(db, ownerId);
	if (!profileId) return [];
	const limit = Math.min(100, Math.max(1, options.limit ?? 30));
	const offset = Math.max(0, options.offset ?? 0);
	const search = options.search?.trim().slice(0, 100) ?? '';
	const searchPattern = `%${search.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')}%`;
	const result = await db.execute<{
		thread_id: string;
		counterpart_name: string;
		last_message_preview: string | null;
		last_sender_id: string | null;
		last_activity_at: Date | string;
		unread_count: number;
	}>(sql`
		SELECT t.id AS thread_id,
			CASE WHEN u.id IS NULL OR u.status = 'deleted' OR u.anonymized_at IS NOT NULL
				THEN 'Deleted account' ELSE u.display_name END AS counterpart_name,
			latest.body AS last_message_preview,
			latest.sender_id AS last_sender_id,
			t.last_activity_at,
			(SELECT count(*)::int FROM direct_messaging.message unread
				WHERE unread.thread_id = t.id AND unread.sender_id <> ${ownerId}::uuid
				AND unread.read_at IS NULL) AS unread_count
		FROM direct_messaging.thread t
		LEFT JOIN identity_and_access."user" u ON u.id = t.seeker_id
		LEFT JOIN LATERAL (
			SELECT body, sender_id FROM direct_messaging.message m
			WHERE m.thread_id = t.id ORDER BY m.sent_at DESC LIMIT 1
		) latest ON TRUE
		WHERE t.provider_profile_id = ${profileId}::uuid
		${options.unreadOnly ? sql`AND EXISTS (SELECT 1 FROM direct_messaging.message unread WHERE unread.thread_id = t.id AND unread.sender_id <> ${ownerId}::uuid AND unread.read_at IS NULL)` : sql``}
		${search ? sql`AND u.display_name ILIKE ${searchPattern} ESCAPE '\\'` : sql``}
		ORDER BY t.last_activity_at DESC, t.id DESC
		LIMIT ${limit} OFFSET ${offset}
	`);
	return result.map((row) => ({
		threadId: row.thread_id as ThreadId,
		counterpartName: row.counterpart_name,
		counterpartPhotoUrl: null,
		lastMessagePreview: row.last_message_preview ?? '',
		lastMessageFromViewer: row.last_sender_id === ownerId,
		lastActivityAt: new Date(row.last_activity_at),
		unreadCount: row.unread_count
	}));
}

export async function threadExistsForSeekerProvider(
	db: Database,
	seekerId: UserId,
	providerProfileId: ProviderProfileId
): Promise<boolean> {
	const rows = await db
		.select({ id: threads.id })
		.from(threads)
		.where(and(eq(threads.seekerId, seekerId), eq(threads.providerProfileId, providerProfileId)))
		.limit(1);
	return rows.length > 0;
}

export async function markDeletedSenderAccountForUser(
	tx: Transaction,
	userId: UserId
): Promise<void> {
	await tx
		.update(messages)
		.set({ isDeletedSenderAccount: true })
		.where(eq(messages.senderId, userId));
}
