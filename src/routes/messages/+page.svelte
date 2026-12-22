<script lang="ts">
	import BrandIcon from '$lib/components/BrandIcon.svelte';
	import Card from '$lib/components/Card.svelte';
	import Button from '$lib/components/Button.svelte';
	import MessagingInboxSwitch from '$lib/components/MessagingInboxSwitch.svelte';
	import ThreadListItem from '$lib/components/ThreadListItem.svelte';
	import { page } from '$app/state';
	import { SvelteURLSearchParams } from 'svelte/reactivity';

	let {
		data
	}: {
		data: {
			signedIn: boolean;
			isProvider: boolean;
			practicePage?: number;
			practiceHasMore?: boolean;
			practiceSearch?: string;
			unreadOnly?: boolean;
			practiceThreads: Array<{
				threadId: string;
				counterpartName: string;
				counterpartPhotoUrl?: string | null;
				lastMessagePreview: string;
				lastMessageFromViewer: boolean;
				lastActivityAt: string;
				unreadCount: number;
			}>;
			threads: Array<{
				threadId: string;
				counterpartName: string;
				counterpartPhotoUrl: string | null;
				lastMessagePreview: string;
				lastMessageFromViewer: boolean;
				lastActivityAt: string;
				unreadCount: number;
			}>;
		};
	} = $props();

	const inbox = $derived(
		data.isProvider && page.url.searchParams.get('inbox') !== 'client' ? 'practice' : 'client'
	);
	const visibleThreads = $derived(inbox === 'practice' ? data.practiceThreads : data.threads);
	const emailVerified = $derived(page.url.searchParams.get('emailVerified') === '1');
	const messageSent = $derived(page.url.searchParams.get('messageSent') === '1');
	function practiceHref(nextPage: number, unreadOnly: boolean, search: string) {
		const params = new SvelteURLSearchParams({ inbox: 'practice' });
		if (nextPage > 1) params.set('page', String(nextPage));
		if (unreadOnly) params.set('filter', 'unread');
		if (search) params.set('search', search);
		return `/messages?${params}`;
	}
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
	{#if data.signedIn && data.isProvider && data.threads.length > 0}
		<MessagingInboxSwitch
			active={inbox}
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
					<Button href="/sign-in?returnTo=/messages" variant="primary">Sign in</Button>
					<Button href="/" variant="secondary">Browse therapists</Button>
				</div>
			</div>
		</Card>
	{:else}
		<section class="section" aria-labelledby="threads-heading">
			<h2 id="threads-heading" class="title">
				{inbox === 'practice' ? 'Practice messages' : 'Conversations'}
				{#if inbox === 'practice' && page.data.unreadCounts?.providerInbox}
					<span class="unread-heading">({page.data.unreadCounts.providerInbox} unread)</span>
				{/if}
			</h2>
			{#if inbox === 'practice'}
				<div class="inbox-tools">
					<nav class="inbox-filters" aria-label="Filter practice messages">
						<a
							class:active={!data.unreadOnly}
							href={practiceHref(1, false, data.practiceSearch ?? '')}
							aria-current={!data.unreadOnly ? 'page' : undefined}
						>
							All
						</a>
						<a
							class:active={data.unreadOnly}
							href={practiceHref(1, true, data.practiceSearch ?? '')}
							aria-current={data.unreadOnly ? 'page' : undefined}
						>
							Unread
						</a>
					</nav>
					<form action="/messages" method="GET" role="search">
						<input type="hidden" name="inbox" value="practice" />
						{#if data.unreadOnly}<input type="hidden" name="filter" value="unread" />{/if}
						<label for="inbox-search">Find a conversation</label>
						<div class="inbox-search">
							<input
								id="inbox-search"
								name="search"
								type="search"
								value={data.practiceSearch ?? ''}
								maxlength="100"
								placeholder="Search by name"
							/><Button type="submit" variant="secondary">Search</Button>
						</div>
					</form>
					{#if data.practiceSearch}<a href={practiceHref(1, data.unreadOnly ?? false, '')}>
							Clear search
						</a>{/if}
				</div>
			{/if}
			{#if visibleThreads.length === 0}
				<Card>
					<p class="body">
						{inbox === 'practice'
							? data.practiceSearch || data.unreadOnly
								? 'No conversations match this filter.'
								: 'No seeker messages yet.'
							: 'No conversations yet. Browse therapists and send a message.'}
					</p>
					{#if inbox === 'client'}<Button href="/" variant="secondary">
							Browse therapists
						</Button>{/if}
				</Card>
			{:else}
				<ul class="thread-list">
					{#each visibleThreads as thread (thread.threadId)}
						<ThreadListItem
							threadId={thread.threadId}
							counterpartName={thread.counterpartName}
							counterpartPhotoUrl={thread.counterpartPhotoUrl ?? null}
							lastMessagePreview={thread.lastMessagePreview}
							lastMessageFromViewer={thread.lastMessageFromViewer}
							lastActivityAt={thread.lastActivityAt}
							unreadCount={thread.unreadCount}
						/>
					{/each}
				</ul>
				{#if inbox === 'practice'}
					<nav class="inbox-pages" aria-label="Conversation pages">
						{#if (data.practicePage ?? 1) > 1}<Button
								variant="secondary"
								href={practiceHref(
									(data.practicePage ?? 1) - 1,
									data.unreadOnly ?? false,
									data.practiceSearch ?? ''
								)}
							>
								Newer conversations
							</Button>{/if}
						{#if data.practiceHasMore}<Button
								variant="secondary"
								href={practiceHref(
									(data.practicePage ?? 1) + 1,
									data.unreadOnly ?? false,
									data.practiceSearch ?? ''
								)}
							>
								Older conversations
							</Button>{/if}
					</nav>
				{/if}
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
	.thread-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		min-inline-size: 0;
		gap: var(--space-md);
	}
	.inbox-tools {
		display: grid;
		gap: var(--space-sm);
	}
	.inbox-filters,
	.inbox-pages,
	.inbox-search {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-sm);
	}
	.inbox-filters a {
		min-height: 44px;
		padding: 10px 18px;
		border: 1px solid var(--color-divider);
		border-radius: var(--radius-pill);
		color: var(--color-ink);
		text-decoration: none;
	}
	.inbox-filters a.active {
		background: var(--color-ink);
		color: var(--color-paper);
	}
	.inbox-tools form {
		display: grid;
		gap: var(--space-xs);
	}
	.inbox-search input {
		flex: 1;
		min-width: 0;
		min-height: 44px;
		border: 1px solid var(--color-divider);
		border-radius: var(--radius-md);
		padding: 0 var(--space-sm);
		font: inherit;
	}
</style>
