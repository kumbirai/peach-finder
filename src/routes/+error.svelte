<script lang="ts">
	import BrandMark from '$lib/components/BrandMark.svelte';
	import { page } from '$app/state';
	import AdminInkStrip from '$lib/components/AdminInkStrip.svelte';
	import AdminNav from '$lib/components/AdminNav.svelte';
	import Button from '$lib/components/Button.svelte';
	import { errorCopy } from '$lib/error-copy';
	import { areaLandingPath } from '$lib/seo/site';

	const copy = $derived(errorCopy(page.status, page.error?.message));
	const signedIn = $derived(page.data.signedIn === true);
	const browseAreas = $derived(
		(page.data.browseAreas ?? []) as Array<{ slug: string; name: string }>
	);
	const messagesHref = $derived(
		signedIn ? '/messages' : '/sign-in?returnTo=%2Fmessages&flow=sign-in'
	);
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
			<BrandMark variant="symbol" width={47} />
		</div>
		<h1 class="headline">{copy.title}</h1>
		<p class="body">{copy.body}</p>
		<div class="actions">
			<Button href="/" variant="primary">Search therapists</Button>
			<a class="text-link" href={messagesHref}>Go to messages</a>
		</div>
		{#if browseAreas.length > 0}
			<nav class="area-recovery" aria-label="Popular areas">
				<p class="label">Browse by area</p>
				<ul class="area-recovery__list">
					{#each browseAreas.slice(0, 6) as area (area.slug)}
						<li>
							<a class="text-link" href={areaLandingPath(area.slug)}>{area.name}</a>
						</li>
					{/each}
				</ul>
			</nav>
		{/if}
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
	.area-recovery {
		margin-top: var(--space-md);
	}
	.area-recovery__list {
		list-style: none;
		margin: var(--space-xs) 0 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-sm);
	}
</style>
