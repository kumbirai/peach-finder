<script lang="ts">
	import Avatar from '$lib/components/Avatar.svelte';
	import Card from '$lib/components/Card.svelte';
	import UnreadBadge from '$lib/components/UnreadBadge.svelte';
	import { formatThreadActivityTime } from '$lib/messaging/format-thread-time';
	import { unreadMessagesBadgeLabel } from '$lib/format-unread';

	let {
		threadId,
		counterpartName,
		counterpartPhotoUrl = null,
		lastMessagePreview,
		lastMessageFromViewer = false,
		lastActivityAt,
		unreadCount
	}: {
		threadId: string;
		counterpartName: string;
		counterpartPhotoUrl?: string | null;
		lastMessagePreview: string;
		lastMessageFromViewer?: boolean;
		lastActivityAt: string;
		unreadCount: number;
	} = $props();

	const activityLabel = $derived(formatThreadActivityTime(lastActivityAt));
	const isUnread = $derived(unreadCount > 0);
</script>

<li class="thread-item" class:unread={isUnread}>
	<!-- The card is the link. An article inside an anchor is omitted from the link's accessible name. -->
	<Card href="/messages/{threadId}" testId="thread-list-item">
		<div class="layout">
			<Avatar name={counterpartName} photoUrl={counterpartPhotoUrl} />
			<div class="text">
				<div class="row">
					<p class="counterpart">{counterpartName}</p>
					<time class="time label" datetime={lastActivityAt}>{activityLabel}</time>
				</div>
				<div class="row preview-row">
					<p class="preview">
						{lastMessagePreview
							? `${lastMessageFromViewer ? 'You: ' : ''}${lastMessagePreview}`
							: 'No messages yet'}
					</p>
					{#if isUnread}
						<UnreadBadge count={unreadCount} label={unreadMessagesBadgeLabel(unreadCount)} />
					{/if}
				</div>
			</div>
		</div>
	</Card>
</li>

<style>
	.thread-item {
		min-inline-size: 0;
		position: relative;
	}
	.thread-item.unread::before {
		content: '';
		position: absolute;
		z-index: 1;
		left: -8px;
		top: 50%;
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--color-ink);
		transform: translateY(-50%);
	}
	.row {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: var(--space-sm);
		min-inline-size: 0;
	}
	.preview-row {
		align-items: center;
		margin-top: var(--space-xs);
	}
	.layout {
		display: flex;
		align-items: center;
		gap: var(--space-md);
		min-inline-size: 0;
	}
	.text {
		flex: 1;
		min-inline-size: 0;
	}
	.counterpart {
		margin: 0;
		color: var(--color-ink);
		font-family: var(--font-body-family);
		font-size: 1.0625rem;
		font-weight: 600;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.time {
		margin: 0;
		color: var(--color-stone);
		flex-shrink: 0;
	}
	.preview {
		margin: 0;
		color: var(--color-stone);
		font-size: 0.875rem;
		flex: 1;
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.thread-item :global(a.card) {
		color: inherit;
		text-decoration: none;
	}
	.thread-item :global(a.card:focus-visible) {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.thread-item.unread .counterpart {
		color: var(--color-ink);
		font-weight: 700;
	}
	.thread-item.unread :global(a.card) {
		background: var(--color-paper);
	}
	.thread-item.unread .preview {
		color: var(--color-ink);
		font-weight: 600;
	}
</style>
