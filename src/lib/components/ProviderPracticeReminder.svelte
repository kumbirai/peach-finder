<script lang="ts">
	import { page } from '$app/state';

	const show = $derived(
		page.url.pathname === '/' &&
			page.data.signedIn === true &&
			page.data.capabilities?.isProvider === true &&
			(page.data.unreadCounts?.providerInbox ?? 0) > 0
	);
	const unread = $derived(page.data.unreadCounts?.providerInbox ?? 0);
	const message = $derived(
		unread === 1
			? 'You have 1 unread message in your practice inbox.'
			: `You have ${unread} unread messages in your practice inbox.`
	);
</script>

{#if show}
	<div class="reminder" role="status" data-testid="provider-practice-reminder">
		<p class="body">{message}</p>
		<a class="text-link" href="/provider/dashboard">Open practice dashboard</a>
	</div>
{/if}

<style>
	.reminder {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--space-sm);
		padding: var(--space-sm) var(--space-md);
		background: var(--color-blush);
		border-bottom: 1px solid var(--color-divider);
		text-align: center;
	}
	.reminder .body {
		margin: 0;
	}
</style>
