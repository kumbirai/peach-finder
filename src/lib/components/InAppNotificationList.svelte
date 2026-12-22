<script lang="ts">
	import Card from '$lib/components/Card.svelte';
	import { formatNotificationDateTime } from '$lib/format-datetime';

	type InAppNotification = {
		id: string;
		category: string;
		title: string;
		body: string;
		deepLinkPath: string;
		actionLabel: string;
		openHref: string;
		createdAt: string;
	};

	let expanded = $state(false);
	let {
		notifications
	}: {
		notifications: InAppNotification[];
	} = $props();
</script>

<section class="in-app-notifications" aria-labelledby="in-app-notifications-heading">
	<h2 id="in-app-notifications-heading" class="title">Recent notifications</h2>
	{#if notifications.length === 0}
		<Card>
			<p class="body empty" data-testid="in-app-notifications-empty">
				No unread notifications. New messages and account updates appear here until you read them.
			</p>
		</Card>
	{:else}
		<ul class="notification-list" data-testid="in-app-notifications-list">
			{#each expanded ? notifications : notifications.slice(0, 3) as notification (notification.id)}
				<li>
					<Card href={notification.openHref} reload>
						<article
							class="notification-item"
							data-testid={`in-app-notification-${notification.id}`}
							data-notification-category={notification.category}
							data-deep-link-path={notification.deepLinkPath}
						>
							<p class="notification-title label">{notification.title}</p>
							<p class="notification-body body">{notification.body}</p>
							<p class="notification-action label">
								<span class="action-label">{notification.actionLabel}</span>
							</p>
							<time class="notification-time" datetime={notification.createdAt}>
								{formatNotificationDateTime(notification.createdAt)}
							</time>
						</article>
					</Card>
				</li>
			{/each}
		</ul>
		{#if notifications.length > 3 && !expanded}
			<button class="show-all" type="button" onclick={() => (expanded = true)}>
				View all {notifications.length} notifications
			</button>
		{/if}
	{/if}
</section>

<style>
	.show-all {
		align-self: start;
		min-height: 44px;
		border: 0;
		background: none;
		color: var(--color-ink);
		font: inherit;
		font-weight: 600;
		text-decoration: underline;
		cursor: pointer;
	}
	.in-app-notifications {
		display: flex;
		flex-direction: column;
		gap: var(--space-xs);
	}

	.title {
		font-family: var(--font-title-family);
		font-size: var(--font-title-size);
		font-weight: var(--font-title-weight);
		line-height: var(--font-title-line-height);
		color: var(--color-ink);
		margin: 0;
	}

	.notification-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-xs);
	}
	.notification-list :global(.card-body) {
		padding: 0;
	}

	.notification-item {
		padding: var(--space-sm) var(--space-md);
		min-height: 44px;
	}

	.notification-title {
		margin: 0 0 var(--space-xs);
		color: var(--color-ink);
	}

	.notification-body {
		margin: 0 0 var(--space-sm);
		color: var(--color-stone);
	}

	.notification-action {
		margin: 0 0 var(--space-xs);
		color: var(--color-peach-deep);
		font-weight: 600;
	}

	.action-label::after {
		content: ' →';
	}

	.notification-time {
		display: block;
		font-size: var(--font-label-size);
		line-height: var(--font-label-line-height);
		color: var(--color-stone);
	}

	.empty {
		margin: 0;
		padding: var(--space-lg);
		color: var(--color-stone);
	}

	@media (prefers-reduced-motion: reduce) {
		:global(.notification-list .card) {
			transition: none;
		}
	}
</style>
