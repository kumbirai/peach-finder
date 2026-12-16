<script lang="ts">
	import type { Snippet } from 'svelte';

	type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

	let {
		variant = 'primary',
		type = 'button',
		disabled = false,
		loading = false,
		href,
		form,
		onclick,
		messageDraftKey,
		ariaLabel,
		ariaExpanded,
		testId,
		children
	}: {
		variant?: Variant;
		type?: 'button' | 'submit';
		disabled?: boolean;
		/** Spinner, aria-busy, and no second submit while the action is in flight. */
		loading?: boolean;
		href?: string;
		form?: string;
		onclick?: (event: MouseEvent) => void;
		messageDraftKey?: string | undefined;
		ariaLabel?: string;
		ariaExpanded?: boolean;
		testId?: string;
		children: Snippet;
	} = $props();

	const unavailable = $derived(disabled || loading);

	function guardLink(event: MouseEvent) {
		if (unavailable) {
			event.preventDefault();
			event.stopImmediatePropagation();
			return;
		}
		onclick?.(event);
	}
</script>

{#if href && messageDraftKey}
	<a
		class="btn btn-{variant}"
		class:btn-loading={loading}
		{href}
		aria-disabled={unavailable}
		aria-busy={loading ? 'true' : undefined}
		aria-label={ariaLabel}
		aria-expanded={ariaExpanded}
		tabindex={unavailable ? -1 : undefined}
		onclick={guardLink}
		data-message-draft-key={messageDraftKey}
		data-testid={testId}
	>
		{#if loading}<span class="spinner" aria-hidden="true"></span>{/if}
		{@render children()}
	</a>
{:else if href}
	<a
		class="btn btn-{variant}"
		class:btn-loading={loading}
		{href}
		aria-disabled={unavailable}
		aria-busy={loading ? 'true' : undefined}
		aria-label={ariaLabel}
		aria-expanded={ariaExpanded}
		tabindex={unavailable ? -1 : undefined}
		onclick={guardLink}
		data-testid={testId}
	>
		{#if loading}<span class="spinner" aria-hidden="true"></span>{/if}
		{@render children()}
	</a>
{:else}
	<button
		class="btn btn-{variant}"
		class:btn-loading={loading}
		{type}
		disabled={unavailable}
		{form}
		{onclick}
		aria-label={ariaLabel}
		aria-expanded={ariaExpanded}
		aria-busy={loading ? 'true' : undefined}
		data-testid={testId}
	>
		{#if loading}<span class="spinner" aria-hidden="true"></span>{/if}
		{@render children()}
	</button>
{/if}

<style>
	.btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		font-family: var(--font-title-family);
		font-size: var(--font-title-size);
		font-weight: var(--font-title-weight);
		line-height: var(--font-title-line-height);
		border-radius: var(--radius-pill);
		padding: 14px 28px;
		cursor: pointer;
		text-decoration: none;
		border: none;
		min-height: 44px;
		transition:
			background var(--motion-duration-fast) var(--motion-ease-out-expo),
			box-shadow var(--motion-duration-fast) var(--motion-ease-out-expo),
			transform var(--motion-duration-fast) var(--motion-ease-out-expo);
	}
	.btn:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.btn-primary {
		background: var(--color-peach-deep);
		color: var(--color-paper);
	}
	.btn-primary:hover:not(:disabled) {
		background: var(--color-peach-deep-hover);
		box-shadow: var(--shadow-lift-hover);
		transform: translateY(-1px);
	}
	.btn-secondary {
		background: var(--color-paper);
		color: var(--color-pine);
		border: 1px solid var(--color-stone);
		padding: 13px 27px;
	}
	.btn-secondary:hover:not(:disabled) {
		background: var(--color-blush);
	}
	.btn-secondary:focus-visible {
		outline-color: var(--color-pine);
	}
	/* Ghost reads as a link-weight action aligned to the column edge, not stray text (M-06). */
	.btn-ghost {
		background: transparent;
		color: var(--color-peach-deep);
		padding-inline: 0;
		font-weight: 600;
	}
	.btn-ghost:hover:not(:disabled) {
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	.btn-danger {
		background: var(--color-error);
		color: var(--color-paper);
	}
	.btn-danger:hover:not(:disabled) {
		background: var(--color-error-hover);
		box-shadow: var(--shadow-lift-hover);
	}
	.btn-danger:focus-visible {
		outline-color: var(--color-error);
	}
	.spinner {
		width: 1rem;
		height: 1rem;
		margin-right: 0.5rem;
		border: 2px solid currentColor;
		border-right-color: transparent;
		border-radius: 50%;
		animation: btn-spin 0.6s linear infinite;
	}
	@media (prefers-reduced-motion: reduce) {
		.spinner {
			animation: none;
		}
	}
	@keyframes btn-spin {
		to {
			transform: rotate(360deg);
		}
	}
	/* Disabled reads as unavailable in every variant: stone, outlined, no fill (P-04). */
	.btn:disabled,
	.btn[aria-disabled='true'] {
		background: transparent;
		color: var(--color-stone);
		border: 1px solid var(--color-divider);
		box-shadow: none;
		cursor: not-allowed;
	}
	.btn-ghost:disabled,
	.btn-ghost[aria-disabled='true'] {
		border: none;
	}
</style>
