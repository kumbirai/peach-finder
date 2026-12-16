<script lang="ts">
	import Avatar from '$lib/components/Avatar.svelte';
	import Card from '$lib/components/Card.svelte';
	import UnreadBadge from '$lib/components/UnreadBadge.svelte';
	import { formatThreadActivityTime } from '$lib/messaging/format-thread-time';

	let {
		threadId,
		counterpartName,
		counterpartPhotoUrl = null,
		lastMessagePreview,
		lastActivityAt,
		unreadCount
	}: {
		threadId: string;
		counterpartName: string;
		counterpartPhotoUrl?: string | null;
		lastMessagePreview: string;
		lastActivityAt: string;
		unreadCount: number;
	} = $props();

	const activityLabel = $derived(formatThreadActivityTime(lastActivityAt));
	const isUnread = $derived(unreadCount > 0);
	const elementId = $props.id();
</script>

<li class="thread-item">
	<a
		class="thread-link"
		class:unread={isUnread}
		href="/messages/{threadId}"
		aria-labelledby={`${elementId}-heading ${elementId}-summary`}
		data-testid="thread-list-item"
	>
		<Card>
			<div class="layout">
				<Avatar name={counterpartName} photoUrl={counterpartPhotoUrl} />
				<div class="text">
					<div class="row" id={`${elementId}-heading`}>
						<p class="counterpart">{counterpartName}</p>
						<time class="time label" datetime={lastActivityAt}>{activityLabel}</time>
					</div>
					<div class="row preview-row" id={`${elementId}-summary`}>
						<p class="preview">{lastMessagePreview}</p>
						{#if isUnread}
							<UnreadBadge count={unreadCount} label="unread messages" />
						{/if}
					</div>
				</div>
			</div>
		</Card>
	</a>
</li>

<style>
	.thread-item {
		min-inline-size: 0;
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
	.thread-link {
		display: block;
		min-inline-size: 0;
		overflow: hidden;
		color: inherit;
		text-decoration: none;
		border-radius: var(--radius-lg);
	}
	.thread-link:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.thread-link.unread .counterpart {
		color: var(--color-ink);
	}
	.thread-link.unread .preview {
		color: var(--color-ink);
		font-weight: 600;
	}
</style>
