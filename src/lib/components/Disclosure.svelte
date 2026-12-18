<script lang="ts">
	import BrandIcon from '$lib/components/BrandIcon.svelte';
	import type { Snippet } from 'svelte';

	/** Styled show/hide section built on native details/summary (M-10). */
	let {
		summary,
		testId,
		framed = false,
		children
	}: {
		summary: string;
		testId?: string;
		/** Draw a bordered panel around the disclosure, for standalone use on a page. */
		framed?: boolean;
		children: Snippet;
	} = $props();
</script>

<!-- Native details owns open state. bind:open fights the summary click and closes the panel. -->
<details class="disclosure" class:disclosure--framed={framed} data-testid={testId}>
	<summary class="disclosure__summary">
		<span>{summary}</span>
		<BrandIcon name="chevron-down" size={18} class="disclosure__chevron" />
	</summary>
	<div class="disclosure__body">
		{@render children()}
	</div>
</details>

<style>
	.disclosure {
		min-width: 0;
	}
	.disclosure--framed {
		border: 1px solid var(--color-divider);
		border-radius: var(--radius-md);
		padding: 0 var(--space-md);
		background: var(--color-paper);
	}
	.disclosure__summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-sm);
		min-height: 44px;
		cursor: pointer;
		list-style: none;
		color: var(--color-ink);
		font-family: var(--font-label-family);
		font-size: 0.875rem;
		font-weight: 600;
	}
	.disclosure__summary::-webkit-details-marker {
		display: none;
	}
	.disclosure__summary:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
		border-radius: var(--radius-sm);
	}
	:global(.disclosure__chevron) {
		flex: none;
		color: var(--color-stone);
		transition: transform var(--motion-duration-fast) var(--motion-ease-out-expo);
	}
	.disclosure[open] > .disclosure__summary :global(.disclosure__chevron) {
		transform: rotate(180deg);
	}
	.disclosure__body {
		padding-bottom: var(--space-md);
	}
	@media (prefers-reduced-motion: reduce) {
		:global(.disclosure__chevron) {
			transition: none;
		}
	}
</style>
