<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import type { NavigationConfig, NavSection } from '$lib/navigation';
	import BrandIcon from './BrandIcon.svelte';
	import BrandMark from './BrandMark.svelte';
	import UnreadBadge from './UnreadBadge.svelte';
	import { unreadInboxPhrase } from '$lib/format-unread';

	/** Rendered once by the root layout; pages never place their own (H-01). */
	let { config }: { config: NavigationConfig } = $props();

	const signedIn = $derived(page.data.signedIn === true);
	const isProvider = $derived(page.data.capabilities?.isProvider === true);
	const seekerUnread = $derived(page.data.unreadCounts?.seekerMessages ?? 0);
	const providerUnread = $derived(page.data.unreadCounts?.providerInbox ?? 0);
	const messagesUnread = $derived(isProvider ? providerUnread : seekerUnread);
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

	const messagesUnreadText = $derived(
		messagesUnread > 0
			? ` (${unreadInboxPhrase(messagesUnread, isProvider ? 'practice' : 'seeker')})`
			: ''
	);
	const dashboardUnreadText = $derived(
		providerUnread > 0 ? ` (${unreadInboxPhrase(providerUnread, 'practice')})` : ''
	);
</script>

{#if config.chrome === 'app'}
	<header class="mobile-header">
		{#if config.backHref}
			<a class="back" href={config.backHref} onclick={goBack} aria-label="Back">
				<BrandIcon name="back" size={22} />
			</a>
		{/if}
		<a class="wordmark" href="/" aria-label="Peach Finder home">
			<BrandMark width={146} alt="Peach Finder" />
		</a>
	</header>
{/if}

<nav class="desktop-nav" aria-label="Primary">
	<a class="wordmark" href="/" aria-label="Peach Finder home">
		<BrandMark width={164} alt="Peach Finder" />
	</a>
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
		{#if messagesUnreadText}<span class="visually-hidden">{messagesUnreadText}</span>{/if}
		<UnreadBadge count={messagesUnread} decorative />
	</a>
	{#if isProvider}
		<a
			class="top-link"
			class:active={isCurrent('provider')}
			aria-current={isCurrent('provider')}
			href="/provider/dashboard"
		>
			<span>Dashboard</span>
			{#if dashboardUnreadText}<span class="visually-hidden">{dashboardUnreadText}</span>{/if}
			<UnreadBadge count={providerUnread} decorative />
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
			<span class="tab-icon-wrap"><BrandIcon name="search" size={22} /></span>
			<span>Search</span>
		</a>
		<a
			class="tab"
			class:active={isCurrent('messages')}
			aria-current={isCurrent('messages')}
			href="/messages"
		>
			<span class="tab-icon-wrap">
				<BrandIcon name="message" size={22} />
				<UnreadBadge count={messagesUnread} variant="icon" decorative />
			</span>
			<span>Messages</span>
			{#if messagesUnreadText}<span class="visually-hidden">{messagesUnreadText}</span>{/if}
		</a>
		{#if isProvider}
			<a
				class="tab"
				class:active={isCurrent('provider')}
				aria-current={isCurrent('provider')}
				href="/provider/dashboard"
			>
				<span class="tab-icon-wrap">
					<BrandIcon name="practice" size={22} />
					<UnreadBadge count={providerUnread} variant="icon" decorative />
				</span>
				<span>Dashboard</span>
				{#if dashboardUnreadText}<span class="visually-hidden">{dashboardUnreadText}</span>{/if}
			</a>
		{/if}
		{#if !signedIn}
			<a
				class="tab"
				class:active={isCurrent('list-practice')}
				aria-current={isCurrent('list-practice')}
				href="/provider/register"
			>
				<span class="tab-icon-wrap"><BrandIcon name="practice" size={22} /></span>
				<span>For therapists</span>
			</a>
		{/if}
		<a
			class="tab"
			class:active={isCurrent('account')}
			aria-current={isCurrent('account')}
			href={accountHref}
		>
			<span class="tab-icon-wrap"><BrandIcon name="account" size={22} /></span>
			<span>{accountLabel}</span>
		</a>
	</nav>
{/if}

<style>
	.wordmark {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		min-width: 0;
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
		text-decoration: underline;
		text-underline-offset: 0.35em;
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
			grid-template-columns: 44px minmax(0, 1fr) 44px;
			align-items: center;
			height: var(--mobile-header-height);
			padding: 0 var(--space-xs);
			background: var(--color-cream);
			box-shadow: 0 1px 0 var(--color-divider);
		}
		.mobile-header .wordmark {
			grid-column: 2;
			justify-self: center;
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
			min-width: 0;
			overflow-wrap: anywhere;
		}
		.tab.active {
			color: var(--color-ink);
			background: var(--color-blush);
			box-shadow: inset 0 2px var(--color-ink);
		}
		.tab-icon-wrap {
			position: relative;
			display: inline-flex;
		}
		:global(body:has(.tabs):not([data-composer-focus='true'])) {
			padding-bottom: var(--mobile-tabs-clearance);
		}
		:global(body[data-composer-focus='true'] .tabs) {
			display: none;
		}
	}
</style>
