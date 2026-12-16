<script lang="ts">
	import { page } from '$app/state';
	import AdminInkStrip from '$lib/components/AdminInkStrip.svelte';
	import AdminNav from '$lib/components/AdminNav.svelte';
	import Button from '$lib/components/Button.svelte';
	import { errorCopy } from '$lib/error-copy';

	const copy = $derived(errorCopy(page.status, page.error?.message));
	const adminPath = $derived(
		page.url.pathname === '/admin' || page.url.pathname.startsWith('/admin/')
	);
	const correlationId = $derived(page.data.correlationId || page.error?.correlationId || '');
</script>

<svelte:head>
	<title>{copy.title} · Peach Finder</title>
</svelte:head>

{#if adminPath}
	{#if !page.url.pathname.startsWith('/admin/login')}
		<AdminInkStrip />
		<AdminNav />
	{/if}
	<main class="error-page error-page--admin" data-testid="admin-error-page">
		<h1 class="headline">{copy.title}</h1>
		<p class="body">{copy.body}</p>
		{#if correlationId}
			<p class="reference">Reference {correlationId}</p>
		{/if}
		<div class="actions">
			<Button href="/admin" variant="primary">Back to Ops dashboard</Button>
			<Button type="button" variant="secondary" onclick={() => location.reload()}>Try again</Button>
		</div>
	</main>
{:else}
	<main class="error-page" data-testid="error-page">
		<div class="illustration" aria-hidden="true">
			<svg width="40" height="40" viewBox="0 0 24 24" fill="none">
				<circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="1.75" />
				<path
					d="M20 20L16.5 16.5"
					stroke="currentColor"
					stroke-width="1.75"
					stroke-linecap="round"
				/>
				<path
					d="M9 9.5h.01M13 9.5h.01M9 13.5c1.2-1 2.8-1 4 0"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
				/>
			</svg>
		</div>
		<h1 class="headline">{copy.title}</h1>
		<p class="body">{copy.body}</p>
		<div class="actions">
			<Button href="/" variant="primary">Search therapists</Button>
			<a class="text-link" href="/messages">Go to messages</a>
		</div>
	</main>
{/if}

<style>
	.error-page {
		display: grid;
		justify-items: center;
		gap: var(--space-md);
		max-width: 32rem;
		margin: 0 auto;
		padding: var(--space-2xl) var(--space-md);
		text-align: center;
	}
	.illustration {
		display: grid;
		place-items: center;
		width: 5rem;
		height: 5rem;
		border-radius: 50%;
		background: var(--color-blush);
		color: var(--color-peach-deep);
	}
	.headline {
		margin: 0;
	}
	.body {
		margin: 0;
		color: var(--color-stone);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: var(--space-md);
	}
	.error-page--admin {
		justify-items: start;
		text-align: start;
		max-width: 36rem;
	}
	.reference {
		margin: 0;
		color: var(--color-stone);
		font-family: ui-monospace, monospace;
		font-size: 0.8125rem;
		word-break: break-all;
	}
</style>
