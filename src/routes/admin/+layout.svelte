<script lang="ts">
	import { onMount } from 'svelte';
	import AdminInkStrip from '$lib/components/AdminInkStrip.svelte';
	import AdminNav from '$lib/components/AdminNav.svelte';
	import { page } from '$app/state';
	import { dismissAdminToast, subscribeAdminToast, type AdminToast } from '$lib/admin/admin-toast';

	let { children } = $props();

	const showConsoleChrome = $derived(!page.url.pathname.startsWith('/admin/login'));
	const isError = $derived(Boolean(page.error));
	let toast = $state<AdminToast | null>(null);

	onMount(() => {
		const stop = subscribeAdminToast((next) => {
			toast = next;
		});
		const onPageShow = (event: PageTransitionEvent) => {
			if (event.persisted) location.reload();
		};
		window.addEventListener('pageshow', onPageShow);
		return () => {
			stop();
			window.removeEventListener('pageshow', onPageShow);
		};
	});
</script>

<svelte:head>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

{#if showConsoleChrome && !isError}
	<AdminInkStrip />
	<AdminNav />
{/if}
<div class="admin-shell">
	{@render children()}
</div>

{#if toast}
	<div class="toast" role="status" data-testid="admin-toast">
		<p>{toast.message}</p>
		{#if toast.action}
			<button type="button" class="toast-action" onclick={() => toast?.action?.run()}>
				{toast.action.label}
			</button>
		{/if}
		{#if toast.link}
			<a href={toast.link.href}>{toast.link.label}</a>
		{/if}
		<button type="button" class="toast-dismiss" onclick={dismissAdminToast}>Dismiss</button>
	</div>
{/if}

<style>
	.admin-shell :global(main.admin-panel) {
		max-width: 72rem;
		margin-inline: auto;
		width: 100%;
	}
	.admin-shell :global(main.admin-panel--wide) {
		max-width: 90rem;
	}
	.toast {
		position: fixed;
		right: var(--space-md);
		bottom: var(--space-md);
		z-index: 40;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-sm);
		max-width: min(28rem, calc(100vw - 2rem));
		padding: var(--space-md);
		border-radius: var(--radius-md);
		background: var(--color-ink);
		color: var(--color-paper);
		box-shadow: var(--shadow-lift-hover);
	}
	.toast p {
		margin: 0;
		flex: 1 1 12rem;
	}
	.toast a,
	.toast-action,
	.toast-dismiss {
		color: var(--color-paper);
		background: transparent;
		border: none;
		font: inherit;
		font-weight: 700;
		text-decoration: underline;
		text-underline-offset: 0.2em;
		min-height: 44px;
		cursor: pointer;
	}
	.toast a:focus-visible,
	.toast-action:focus-visible,
	.toast-dismiss:focus-visible {
		outline: 2px solid var(--color-paper);
		outline-offset: 2px;
	}
</style>
