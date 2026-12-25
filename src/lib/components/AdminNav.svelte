<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';

	type AdminTab = {
		href: string;
		label: string;
		match: (path: string) => boolean;
	};

	const tabs: AdminTab[] = [
		{ href: '/admin', label: 'Overview', match: (path) => path === '/admin' },
		{
			href: '/admin/identity',
			label: 'Identity queue',
			match: (path) => path.startsWith('/admin/identity')
		},
		{
			href: '/admin/reports',
			label: 'Reports queue',
			match: (path) => path.startsWith('/admin/reports')
		},
		{
			href: '/admin/accounts',
			label: 'Accounts',
			match: (path) => path.startsWith('/admin/accounts')
		},
		{
			href: '/admin/billing',
			label: 'Payments',
			match: (path) => path.startsWith('/admin/billing')
		},
		{
			href: '/admin/moderation',
			label: 'Moderation',
			match: (path) => path.startsWith('/admin/moderation')
		},
		{
			href: '/admin/config',
			label: 'Platform config',
			match: (path) => path.startsWith('/admin/config')
		},
		{
			href: '/admin/search',
			label: 'Search demand',
			match: (path) => path.startsWith('/admin/search')
		},
		{ href: '/admin/audit', label: 'Audit log', match: (path) => path.startsWith('/admin/audit') }
	];

	let wideNav = $state<HTMLElement>();
	const current = $derived(
		tabs.find((tab) => tab.match(page.url.pathname))?.label ?? 'Choose a section'
	);

	onMount(() => {
		wideNav
			?.querySelector('[aria-current="page"]')
			?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
	});
</script>

<details class="admin-disclosure">
	<summary aria-label="Admin section, {current}">
		<span class="summary-current">{current}</span>
	</summary>
	<nav aria-label="Admin console sections">
		{#each tabs as tab (tab.href)}
			<a href={tab.href} aria-current={tab.match(page.url.pathname) ? 'page' : undefined}>
				{tab.label}
			</a>
		{/each}
	</nav>
</details>

<nav class="admin-tabs" aria-label="Admin console sections" bind:this={wideNav}>
	{#each tabs as tab (tab.href)}
		<a
			class="admin-tab"
			href={tab.href}
			aria-current={tab.match(page.url.pathname) ? 'page' : undefined}
		>
			{tab.label}
		</a>
	{/each}
</nav>

<style>
	.admin-disclosure {
		display: none;
		margin: var(--space-md) var(--space-lg) 0;
	}
	.summary-current {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.admin-disclosure summary {
		min-height: 44px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-sm);
		cursor: pointer;
		font-weight: 600;
		list-style: none;
		padding: 0 var(--space-md);
		border: 1px solid var(--color-stone);
		border-radius: var(--radius-md);
		background: var(--color-paper);
	}
	.admin-disclosure summary::-webkit-details-marker {
		display: none;
	}
	.admin-disclosure summary::after {
		content: '';
		width: 0.5rem;
		height: 0.5rem;
		border-right: 2px solid currentColor;
		border-bottom: 2px solid currentColor;
		transform: rotate(45deg);
		flex-shrink: 0;
	}
	.admin-disclosure[open] summary::after {
		transform: rotate(225deg);
	}
	.admin-disclosure summary:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.admin-disclosure nav {
		display: grid;
		margin-top: var(--space-xs);
	}
	.admin-disclosure a {
		min-height: 44px;
		display: flex;
		align-items: center;
		color: var(--color-ink);
		text-decoration: none;
		padding-inline: var(--space-sm);
	}
	.admin-disclosure a[aria-current='page'] {
		color: var(--color-peach-deep);
	}
	.admin-tabs {
		display: flex;
		gap: var(--space-xs);
		padding: var(--space-md) var(--space-lg) 0;
		overflow-x: auto;
		border-bottom: 1px solid var(--color-divider);
	}
	@media (max-width: 767px) {
		.admin-tabs {
			display: none;
		}
		.admin-disclosure {
			display: block;
		}
	}

	.admin-tab {
		background: none;
		border: none;
		padding: 10px 16px;
		font-family: var(--font-body-family);
		font-weight: 600;
		font-size: 0.9375rem;
		color: var(--color-stone);
		cursor: pointer;
		white-space: nowrap;
		border-bottom: 2px solid transparent;
		margin-bottom: -1px;
		min-height: 44px;
		text-decoration: none;
		border-radius: var(--radius-pill) var(--radius-pill) 0 0;
	}

	.admin-tab[aria-current='page'] {
		color: var(--color-ink);
		border-bottom-color: var(--color-peach-deep);
	}

	.admin-tab:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
</style>
