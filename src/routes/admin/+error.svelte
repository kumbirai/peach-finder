<script lang="ts">
	import { page } from '$app/state';
	import AdminInkStrip from '$lib/components/AdminInkStrip.svelte';
	import AdminNav from '$lib/components/AdminNav.svelte';
	import Button from '$lib/components/Button.svelte';
	import { errorCopy } from '$lib/error-copy';

	const copy = $derived(errorCopy(page.status, page.error?.message));
	const correlationId = $derived(page.data.correlationId || page.error?.correlationId || '');
</script>

<svelte:head>
	<title>{copy.title} — Peach Finder Admin</title>
</svelte:head>

{#if !page.url.pathname.startsWith('/admin/login')}
	<AdminInkStrip />
	<AdminNav />
{/if}

<main class="error-page" data-testid="admin-error-page">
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

<style>
	.error-page {
		display: grid;
		justify-items: start;
		gap: var(--space-md);
		max-width: 36rem;
		margin: 0 auto;
		padding: var(--space-xl) var(--space-lg);
	}
	.headline,
	.body,
	.reference {
		margin: 0;
	}
	.body,
	.reference {
		color: var(--color-stone);
	}
	.reference {
		font-family: ui-monospace, monospace;
		font-size: 0.8125rem;
		word-break: break-all;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
	}
</style>
