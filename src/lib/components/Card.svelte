<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		href,
		photo,
		reload = false,
		fill = false,
		testId,
		children
	}: {
		href?: string;
		photo?: Snippet;
		/** Full document load. Required for server redirect endpoints that are not pages. */
		reload?: boolean;
		/** Stretch to the grid row and lay the body out as a column, so a trailing action aligns. */
		fill?: boolean;
		testId?: string;
		children: Snippet;
	} = $props();
</script>

{#if href}
	<a
		class="card"
		class:card--fill={fill}
		{href}
		data-testid={testId}
		data-sveltekit-reload={reload ? '' : undefined}
	>
		{#if photo}{@render photo()}{/if}
		<div class="card-body">{@render children()}</div>
	</a>
{:else}
	<article class="card" class:card--fill={fill} data-testid={testId}>
		{#if photo}{@render photo()}{/if}
		<div class="card-body">{@render children()}</div>
	</article>
{/if}

<style>
	.card {
		display: block;
		min-inline-size: 0;
		max-inline-size: 100%;
		background: var(--color-paper);
		border-radius: var(--radius-lg);
		overflow: hidden;
		box-shadow: var(--shadow-ambient-rest);
		text-decoration: none;
		color: inherit;
		transition:
			box-shadow var(--motion-duration-standard) var(--motion-ease-out-expo),
			transform var(--motion-duration-standard) var(--motion-ease-out-expo);
	}
	.card:has(:global([data-expanded='true'][data-component='badge'])) {
		position: relative;
		z-index: 3;
		overflow: visible;
	}
	@media (hover: hover) {
		.card:hover {
			box-shadow: var(--shadow-lift-hover);
		}
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.card:hover {
			transform: translateY(-2px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.card {
			transition: none;
		}
	}
	.card:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.card :global(.card-photo) {
		width: 100%;
		aspect-ratio: var(--card-photo-ratio, 4 / 3);
		object-fit: cover;
		display: block;
		background: var(--color-blush);
	}
	.card :global(.card-body) {
		padding: var(--space-lg);
	}
	.card--fill {
		display: flex;
		flex-direction: column;
		block-size: 100%;
	}
	.card--fill :global(.card-body) {
		flex: 1;
		display: flex;
		flex-direction: column;
	}
</style>
