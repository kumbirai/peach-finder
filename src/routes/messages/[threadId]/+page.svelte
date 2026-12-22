<script lang="ts">
	import ThreadConversation from '$lib/components/ThreadConversation.svelte';
	import type { CounterpartSummary } from '$lib/messaging/counterpart';
	import type { ThreadMessage } from '$lib/messaging/types';

	let {
		data
	}: {
		data: {
			threadId: string;
			viewerId: string;
			counterpartName: string;
			counterpartUserId: string;
			counterpart: CounterpartSummary;
			messages: ThreadMessage[];
			olderCursor: string | null;
			forcePolling: boolean;
			backHref: string;
			viewerRole: 'seeker' | 'provider';
		};
	} = $props();
</script>

<svelte:head>
	<title>{data.counterpartName} — Peach Finder</title>
</svelte:head>

<main class="page">
	<ThreadConversation
		threadId={data.threadId}
		viewerId={data.viewerId}
		counterpartName={data.counterpartName}
		counterpartUserId={data.counterpartUserId}
		counterpart={data.counterpart}
		initialMessages={data.messages}
		olderCursor={data.olderCursor}
		backHref={data.backHref}
		forcePolling={data.forcePolling}
		showQuickStartPrompts={data.viewerRole === 'seeker'}
		showResponseTimeDisclosure={data.viewerRole === 'provider'}
	/>
</main>

<style>
	.page {
		max-width: 40rem;
		margin: 0 auto;
		min-height: calc(100dvh - 5rem);
		display: flex;
		flex-direction: column;
		padding: var(--space-md) max(var(--space-md), env(safe-area-inset-left))
			max(var(--space-md), env(safe-area-inset-bottom))
			max(var(--space-md), env(safe-area-inset-right));
	}
</style>
