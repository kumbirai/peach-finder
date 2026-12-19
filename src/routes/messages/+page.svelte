<script lang="ts">
	import BrandIcon from '$lib/components/BrandIcon.svelte';
	import Card from '$lib/components/Card.svelte';
	import Button from '$lib/components/Button.svelte';
	import MessagingInboxSwitch from '$lib/components/MessagingInboxSwitch.svelte';
	import ThreadListItem from '$lib/components/ThreadListItem.svelte';
	import { page } from '$app/state';

	let {
		data
	}: {
		data: {
			signedIn: boolean;
			threads: Array<{
				threadId: string;
				counterpartName: string;
				counterpartPhotoUrl: string | null;
				lastMessagePreview: string;
				lastActivityAt: string;
				unreadCount: number;
			}>;
			reviews: Array<{
				id: string;
				providerName: string;
				rating: number;
				body: string;
			}>;
		};
	} = $props();

	const emailVerified = $derived(page.url.searchParams.get('emailVerified') === '1');
	const messageSent = $derived(page.url.searchParams.get('messageSent') === '1');
</script>

<svelte:head>
	<title>Messages — Peach Finder</title>
</svelte:head>

<main class="page">
	<h1 class="headline">Messages</h1>
	{#if emailVerified}
		<p class="intro" role="status">Your email is verified.</p>
	{/if}
	{#if messageSent}
		<p class="intro" role="status">Your message was sent.</p>
	{/if}
	{#if data.signedIn && page.data.capabilities?.isProvider}
		<MessagingInboxSwitch
			active="client"
			clientUnread={page.data.unreadCounts?.seekerMessages ?? 0}
			practiceUnread={page.data.unreadCounts?.providerInbox ?? 0}
		/>
	{/if}

	{#if !data.signedIn}
		<Card>
			<div class="empty-messages" data-testid="messages-signed-out-empty">
				<div class="empty-icon" aria-hidden="true">
					<BrandIcon name="message" size={28} />
				</div>
				<h2 class="title">Your conversations live here</h2>
				<p class="body">
					Sign in to message therapists, pick up threads, and see replies in one place.
				</p>
				<div class="empty-actions">
					<Button href="/" variant="primary">Browse therapists</Button>
					<Button href="/sign-in?returnTo=/messages" variant="secondary">Sign in</Button>
				</div>
			</div>
		</Card>
	{:else}
		<section class="section" aria-labelledby="threads-heading">
			<h2 id="threads-heading" class="title">Conversations</h2>
			{#if data.threads.length === 0}
				<Card>
					<p class="body">No conversations yet. Browse therapists and send a message.</p>
					<Button href="/" variant="secondary">Browse therapists</Button>
				</Card>
			{:else}
				<ul class="thread-list">
					{#each data.threads as thread (thread.threadId)}
						<ThreadListItem
							threadId={thread.threadId}
							counterpartName={thread.counterpartName}
							counterpartPhotoUrl={thread.counterpartPhotoUrl}
							lastMessagePreview={thread.lastMessagePreview}
							lastActivityAt={thread.lastActivityAt}
							unreadCount={thread.unreadCount}
						/>
					{/each}
				</ul>
			{/if}
		</section>

		<section class="section" aria-labelledby="reviews-heading">
			<h2 id="reviews-heading" class="title">Reviews you wrote</h2>
			{#if data.reviews.length === 0}
				<Card>
					<p class="body">You have not written any reviews yet.</p>
				</Card>
			{:else}
				<ul class="review-list">
					{#each data.reviews as review (review.id)}
						<li>
							<Card>
								<p class="label">{review.providerName} · {review.rating} stars</p>
								<p class="body">{review.body}</p>
							</Card>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}
</main>

<style>
	.page {
		max-width: 40rem;
		margin: 0 auto;
		padding: var(--space-xl) var(--space-md);
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		min-inline-size: 0;
		gap: var(--space-xl);
	}
	.intro {
		margin: 0;
		color: var(--color-stone);
	}
	.section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		min-inline-size: 0;
		gap: var(--space-md);
	}
	.empty-messages {
		display: grid;
		justify-items: center;
		gap: var(--space-md);
		text-align: center;
		padding: var(--space-md) 0;
	}
	.empty-icon {
		display: grid;
		place-items: center;
		width: 3.5rem;
		height: 3.5rem;
		border-radius: 50%;
		background: var(--color-blush);
		color: var(--color-peach-deep);
	}
	.empty-actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-sm);
	}
	.empty-messages .title {
		margin: 0;
		font-size: 1.25rem;
	}
	.thread-list,
	.review-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		min-inline-size: 0;
		gap: var(--space-md);
	}
</style>
