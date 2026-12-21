<script lang="ts">
	import UnreadBadge from '$lib/components/UnreadBadge.svelte';
	import { unreadInboxPhrase } from '$lib/format-unread';

	let {
		active,
		clientUnread = 0,
		practiceUnread = 0
	}: {
		active: 'client' | 'practice';
		clientUnread?: number;
		practiceUnread?: number;
	} = $props();

	const clientLabel = $derived(unreadInboxPhrase(clientUnread, 'seeker'));
	const practiceLabel = $derived(unreadInboxPhrase(practiceUnread, 'practice'));
</script>

<nav class="inbox-switch" aria-label="Message inbox">
	<a
		class="inbox-tab"
		href="/messages?inbox=client"
		aria-current={active === 'client' ? 'page' : undefined}
		data-testid="inbox-switch-client"
	>
		<span>Client</span>
		{#if clientUnread > 0}
			<UnreadBadge count={clientUnread} decorative />
			{#if clientLabel}<span class="visually-hidden">{clientLabel}</span>{/if}
		{/if}
	</a>
	<a
		class="inbox-tab"
		href="/messages?inbox=practice"
		aria-current={active === 'practice' ? 'page' : undefined}
		data-testid="inbox-switch-practice"
	>
		<span>Practice</span>
		{#if practiceUnread > 0}
			<UnreadBadge count={practiceUnread} decorative />
			{#if practiceLabel}<span class="visually-hidden">{practiceLabel}</span>{/if}
		{/if}
	</a>
</nav>

<style>
	.inbox-switch {
		display: flex;
		gap: var(--space-xs);
		padding: var(--space-xs);
		border-radius: var(--radius-pill);
		background: var(--color-blush);
		width: fit-content;
		max-width: 100%;
	}
	.inbox-tab {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: var(--space-xs);
		padding: var(--space-sm) var(--space-md);
		border-radius: var(--radius-pill);
		text-decoration: none;
		color: var(--color-ink);
		font-family: var(--font-label-family);
		font-size: var(--font-label-size);
		font-weight: 600;
	}
	.inbox-tab[aria-current='page'] {
		background: var(--color-paper);
		box-shadow: var(--shadow-ambient-rest);
	}
	.inbox-tab:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
</style>
