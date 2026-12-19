<script lang="ts">
	import BrandIcon from '$lib/components/BrandIcon.svelte';

	let {
		items,
		clearHref
	}: {
		items: { key: string; label: string; href: string }[];
		clearHref: string;
	} = $props();
</script>

{#if items.length}
	<div
		class="applied-filters"
		data-testid="applied-filter-summary"
		role="group"
		aria-label="Active filters"
	>
		{#each items as item (item.key)}
			<a class="applied-chip" href={item.href} aria-label={`${item.label}, remove filter`}>
				{item.label}
				<BrandIcon name="close" size={16} />
			</a>
		{/each}
		{#if items.length > 1}
			<a class="applied-chip applied-chip--clear" href={clearHref}>Clear all</a>
		{/if}
	</div>
{/if}

<style>
	.applied-filters {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
	}
	.applied-chip {
		display: inline-flex;
		align-items: center;
		gap: var(--space-xs);
		min-height: 44px;
		max-inline-size: 100%;
		padding: var(--space-xs) var(--space-md);
		border: 1px solid var(--color-ink);
		border-radius: var(--radius-pill);
		background: var(--color-ink);
		color: var(--color-paper);
		font-family: var(--font-label-family);
		font-size: var(--font-label-size);
		font-weight: var(--font-label-weight);
		line-height: var(--font-label-line-height);
		text-decoration: none;
		overflow-wrap: anywhere;
	}
	.applied-chip:hover {
		background: var(--color-peach-deep-hover);
	}
	.applied-chip--clear {
		background: var(--color-paper);
		color: var(--color-ink);
		border-color: var(--color-stone);
	}
	.applied-chip--clear:hover {
		background: var(--color-blush);
	}
</style>
