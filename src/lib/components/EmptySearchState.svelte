<script lang="ts">
	import BrandIcon from '$lib/components/BrandIcon.svelte';
	import Button from '$lib/components/Button.svelte';
	import type { AppliedIntent } from '$lib/types/discovery';

	let {
		appliedIntents = [],
		query = '',
		clearQueryHref = '/',
		clearEverythingHref = '/',
		editSearchHref = null,
		recoveryLinks = [],
		relaxationActionLabel = null,
		relaxationHref = null
	}: {
		appliedIntents?: AppliedIntent[];
		query?: string;
		clearQueryHref?: string;
		clearEverythingHref?: string;
		editSearchHref?: string | null;
		recoveryLinks?: Array<{ label: string; href: string }>;
		relaxationActionLabel?: string | null;
		relaxationHref?: string | null;
	} = $props();

	const filterSummary = $derived(appliedIntents.map((intent) => intent.label).join(', '));
</script>

<div class="empty-state" data-testid="empty-search-state">
	<div class="icon-wrap" aria-hidden="true">
		<BrandIcon name="search" size={28} />
	</div>

	<h2 class="headline">
		{query
			? 'No therapists match your search'
			: appliedIntents.length
				? 'No one matches those filters yet'
				: 'No therapists to show'}
	</h2>
	{#if query}
		<p class="body hint">
			Try a service or area Peach Finder recognises, such as <strong>
				deep tissue in Rosebank
			</strong>
			or adjust the filters above.
		</p>
	{/if}

	{#if appliedIntents.length > 0}
		<p class="body">
			Applied filters
			<span class="filters" data-testid="constraining-filters">{filterSummary}</span>.
		</p>
	{/if}

	<div class="actions">
		{#if query && editSearchHref}
			<div data-testid="edit-search-action">
				<Button href={editSearchHref} variant="primary">Edit search</Button>
			</div>
		{/if}
		{#each recoveryLinks as link (link.href)}
			<Button href={link.href} variant="secondary">{link.label}</Button>
		{/each}
		{#if query}
			<Button href={clearQueryHref} variant={editSearchHref ? 'secondary' : 'primary'}>
				Clear search
			</Button>
		{:else if relaxationHref && relaxationActionLabel}
			<div data-testid="relaxation-action">
				<Button href={relaxationHref} variant="primary">{relaxationActionLabel}</Button>
			</div>
		{/if}
		{#if appliedIntents.length > 0}
			<a class="text-link clear-everything" href={clearEverythingHref}>Clear everything</a>
		{/if}
	</div>
</div>

<style>
	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: var(--space-md);
		padding: var(--space-2xl) var(--space-lg);
		background: var(--color-paper);
		border-radius: var(--radius-lg);
		box-shadow: var(--shadow-ambient-rest);
	}
	.actions {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-sm);
	}
	.clear-everything {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
	}
	.icon-wrap {
		width: 4rem;
		height: 4rem;
		border-radius: 50%;
		background: var(--color-blush);
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--color-peach-deep);
	}
	.headline {
		font-family: var(--font-display-family);
		font-weight: var(--font-headline-weight);
		font-size: 1.375rem;
		color: var(--color-ink);
		margin: 0;
	}
	.body {
		color: var(--color-stone);
		max-width: 42ch;
		margin: 0;
		line-height: 1.5;
	}
	.filters {
		color: var(--color-ink);
		font-weight: 600;
	}
</style>
