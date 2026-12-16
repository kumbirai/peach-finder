<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import type { NavigationConfig, NavSection } from '$lib/navigation';
	import UnreadBadge from './UnreadBadge.svelte';

	/** Rendered once by the root layout; pages never place their own (H-01). */
	let { config }: { config: NavigationConfig } = $props();

	const signedIn = $derived(page.data.signedIn === true);
	const isProvider = $derived(page.data.capabilities?.isProvider === true);
	const seekerUnread = $derived(page.data.unreadCounts?.seekerMessages ?? 0);
	const providerUnread = $derived(page.data.unreadCounts?.providerInbox ?? 0);
	const accountLabel = $derived(signedIn ? 'Account' : 'Sign in');
	const accountHref = $derived(signedIn ? '/profile' : '/sign-in');

	let cameFromInsideApp = $state(false);
	afterNavigate(({ from }) => {
		cameFromInsideApp = from != null;
	});

	function goBack(event: MouseEvent) {
		if (!cameFromInsideApp || event.metaKey || event.ctrlKey || event.shiftKey) return;
		event.preventDefault();
		history.back();
	}

	function isCurrent(section: NavSection): 'page' | undefined {
		return config.current === section ? 'page' : undefined;
	}
</script>

{#snippet icon(name: 'search' | 'messages' | 'provider' | 'list-practice' | 'account')}
	<svg class="tab-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
		{#if name === 'search'}
			<circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" />
			<path d="M20 20L16.5 16.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
		{:else if name === 'messages'}
			<path
				d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"
				stroke="currentColor"
				stroke-width="2"
				stroke-linejoin="round"
			/>
		{:else if name === 'provider'}
			<rect x="3" y="3" width="18" height="18" rx="4" stroke="currentColor" stroke-width="2" />
			<path
				d="M8 15V9M12 15V7M16 15v-4"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
			/>
		{:else if name === 'list-practice'}
			<path
				d="M4 20h16M6 16V8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8M9 12h6"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
			/>
		{:else}
			<circle cx="12" cy="8" r="4" stroke="currentColor" stroke-width="2" />
			<path d="M4 20c0-4.4 3.6-7 8-7s8 2.6 8 7" stroke="currentColor" stroke-width="2" />
		{/if}
	</svg>
{/snippet}

{#if config.chrome === 'app'}
	<header class="mobile-header">
		{#if config.backHref}
			<a class="back" href={config.backHref} onclick={goBack} aria-label="Back">
				<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<path
						d="M15 5l-7 7 7 7"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
			</a>
		{/if}
		<a class="wordmark title" href="/" aria-label="Peach Finder home">peach·finder</a>
	</header>
{/if}

<nav class="desktop-nav" aria-label="Primary">
	<a class="wordmark title" href="/">peach·finder</a>
	<a
		class="top-link"
		class:active={isCurrent('search')}
		aria-current={isCurrent('search')}
		href="/"
	>
		Search
	</a>
	<a
		class="top-link"
		class:active={isCurrent('messages')}
		aria-current={isCurrent('messages')}
		href="/messages"
	>
		<span>Messages</span>
		<UnreadBadge count={seekerUnread} label="unread seeker messages" />
	</a>
	{#if isProvider}
		<a
			class="top-link"
			class:active={isCurrent('provider')}
			aria-current={isCurrent('provider')}
			href="/provider/dashboard"
		>
			<span>Dashboard</span>
			<UnreadBadge count={providerUnread} label="unread provider messages" />
		</a>
	{/if}
	{#if !signedIn}
		<a
			class="top-link"
			class:active={isCurrent('list-practice')}
			aria-current={isCurrent('list-practice')}
			href="/provider/register"
		>
			List your practice
		</a>
	{/if}
	<a
		class="top-link account-link"
		class:active={isCurrent('account')}
		aria-current={isCurrent('account')}
		href={accountHref}
	>
		{accountLabel}
	</a>
</nav>

{#if !config.hideTabs}
	<nav class="tabs" aria-label="Primary">
		<a class="tab" class:active={isCurrent('search')} aria-current={isCurrent('search')} href="/">
			<span class="tab-icon-wrap">{@render icon('search')}</span>
			<span>Search</span>
		</a>
		<a
			class="tab"
			class:active={isCurrent('messages')}
			aria-current={isCurrent('messages')}
			href="/messages"
		>
			<span class="tab-icon-wrap">
				{@render icon('messages')}
				<UnreadBadge count={seekerUnread} label="unread seeker messages" variant="icon" />
			</span>
			<span>Messages</span>
		</a>
		{#if isProvider}
			<a
				class="tab"
				class:active={isCurrent('provider')}
				aria-current={isCurrent('provider')}
				href="/provider/dashboard"
			>
				<span class="tab-icon-wrap">
					{@render icon('provider')}
					<UnreadBadge count={providerUnread} label="unread provider messages" variant="icon" />
				</span>
				<span>Dashboard</span>
			</a>
		{/if}
		{#if !signedIn}
			<a
				class="tab"
				class:active={isCurrent('list-practice')}
				aria-current={isCurrent('list-practice')}
				href="/provider/register"
			>
				<span class="tab-icon-wrap">{@render icon('list-practice')}</span>
				<span>List practice</span>
			</a>
		{/if}
		<a
			class="tab"
			class:active={isCurrent('account')}
			aria-current={isCurrent('account')}
			href={accountHref}
		>
			<span class="tab-icon-wrap">{@render icon('account')}</span>
			<span>{accountLabel}</span>
		</a>
	</nav>
{/if}

<style>
	.wordmark {
		color: var(--color-ink);
		text-decoration: none;
		white-space: nowrap;
	}
	.mobile-header {
		display: none;
	}
	.desktop-nav {
		display: flex;
		align-items: center;
		gap: var(--space-lg);
		padding: var(--space-md) var(--space-xl);
		background: var(--color-cream);
	}
	.top-link {
		display: inline-flex;
		align-items: center;
		gap: var(--space-xs);
		min-height: 44px;
		color: var(--color-stone);
		font-family: var(--font-label-family);
		font-size: var(--font-label-size);
		font-weight: var(--font-label-weight);
		letter-spacing: var(--font-label-letter-spacing);
		text-decoration: none;
		white-space: nowrap;
	}
	.top-link:hover {
		color: var(--color-ink);
	}
	.top-link.active {
		color: var(--color-peach-deep);
	}
	.account-link {
		margin-left: auto;
	}
	.top-link:focus-visible,
	.tab:focus-visible,
	.back:focus-visible,
	.wordmark:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
		border-radius: var(--radius-sm);
	}
	.tabs {
		display: none;
	}
	@media (max-width: 767px) {
		.desktop-nav {
			display: none;
		}
		/* Slim brand header with a way back from detail pages (H-02). */
		.mobile-header {
			position: sticky;
			top: 0;
			z-index: 30;
			display: grid;
			grid-template-columns: 44px 1fr 44px;
			align-items: center;
			height: var(--mobile-header-height);
			padding: 0 var(--space-xs);
			background: var(--color-cream);
			box-shadow: 0 1px 0 var(--color-divider);
		}
		.mobile-header .wordmark {
			grid-column: 2;
			justify-self: center;
			font-size: 1.125rem;
		}
		.back {
			grid-column: 1;
			display: inline-flex;
			align-items: center;
			justify-content: center;
			width: 44px;
			height: 44px;
			color: var(--color-ink);
		}
		.tabs {
			position: fixed;
			inset: auto 0 0;
			z-index: 30;
			display: flex;
			padding-bottom: env(safe-area-inset-bottom, 0px);
			background: var(--color-paper);
			box-shadow: var(--shadow-sheet);
		}
		.tab {
			flex: 1;
			display: flex;
			flex-direction: column;
			align-items: center;
			gap: 4px;
			min-height: 56px;
			padding: 8px 2px 6px;
			color: var(--color-stone);
			font-family: var(--font-label-family);
			font-size: var(--font-label-size);
			font-weight: var(--font-label-weight);
			letter-spacing: var(--font-label-letter-spacing);
			text-align: center;
			text-decoration: none;
			white-space: nowrap;
		}
		.tab.active {
			color: var(--color-peach-deep);
		}
		.tab-icon-wrap {
			position: relative;
			display: inline-flex;
		}
		:global(body:has(.tabs):not([data-composer-focus='true'])) {
			padding-bottom: calc(4.75rem + env(safe-area-inset-bottom, 0px));
		}
		:global(body[data-composer-focus='true'] .tabs) {
			display: none;
		}
	}
</style>
