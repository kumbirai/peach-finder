<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		selected = false,
		label = '',
		intentKey,
		href,
		children,
		onclick
	}: {
		selected?: boolean;
		label?: string;
		intentKey?: string;
		href?: string | undefined;
		children: Snippet;
		onclick?: (event: MouseEvent) => void;
	} = $props();

	const accessibleName = $derived(
		selected && label ? `Selected ${label}. Remove ${label} filter` : undefined
	);
</script>

{#if href}
	<a
		class="chip"
		class:chip-selected={selected}
		{href}
		data-intent-key={intentKey}
		aria-label={accessibleName}
	>
		{#if selected}
			<svg class="chip-mark" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
				<path
					d="M3.5 8.5l3 3 6-7"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</svg>
		{/if}
		{@render children()}
	</a>
{:else}
	<button
		class="chip"
		class:chip-selected={selected}
		type="button"
		data-intent-key={intentKey}
		{onclick}
		aria-pressed={selected}
		aria-label={accessibleName}
	>
		{#if selected}
			<svg class="chip-mark" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
				<path
					d="M3.5 8.5l3 3 6-7"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</svg>
		{/if}
		{@render children()}
	</button>
{/if}

<style>
	.chip {
		font-family: var(--font-label-family);
		font-size: var(--font-label-size);
		font-weight: var(--font-label-weight);
		letter-spacing: var(--font-label-letter-spacing);
		background: var(--color-paper);
		color: var(--color-ink);
		border: 1px solid var(--color-stone);
		border-radius: var(--radius-pill);
		padding: 8px 16px;
		cursor: pointer;
		min-height: 44px;
		transition: background var(--motion-duration-fast) var(--motion-ease-out-expo);
		text-decoration: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}
	.chip:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.chip-selected {
		background: var(--color-ink);
		color: var(--color-paper);
		border-color: var(--color-ink);
	}
	.chip-mark {
		flex: none;
		margin-right: 6px;
	}
</style>
