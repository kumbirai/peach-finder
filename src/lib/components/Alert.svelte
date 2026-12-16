<script lang="ts">
	import type { Snippet } from 'svelte';

	/** Inline message box for form outcomes: an icon plus text, never colour alone (M-22). */
	let {
		tone = 'error',
		testId,
		children
	}: {
		tone?: 'error' | 'success' | 'info';
		testId?: string;
		children: Snippet;
	} = $props();
</script>

<div class="alert alert--{tone}" role={tone === 'error' ? 'alert' : 'status'} data-testid={testId}>
	<svg
		class="alert__icon"
		width="20"
		height="20"
		viewBox="0 0 24 24"
		fill="none"
		aria-hidden="true"
	>
		{#if tone === 'success'}
			<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" />
			<path
				d="M8 12.5l2.5 2.5L16 9.5"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		{:else}
			<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" />
			<path
				d={tone === 'error' ? 'M12 7.5v5.5M12 16.5v.01' : 'M12 11v5.5M12 7.5v.01'}
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
			/>
		{/if}
	</svg>
	<div class="alert__body">{@render children()}</div>
</div>

<style>
	.alert {
		display: flex;
		align-items: flex-start;
		gap: var(--space-sm);
		padding: var(--space-sm) var(--space-md);
		border-radius: var(--radius-md);
		background: var(--color-blush);
		color: var(--color-ink);
		line-height: 1.45;
	}
	.alert__icon {
		flex: none;
		margin-top: 1px;
	}
	.alert--error .alert__icon {
		color: var(--color-error);
	}
	.alert--success .alert__icon {
		color: var(--color-pine);
	}
	.alert--info .alert__icon {
		color: var(--color-stone);
	}
	.alert__body {
		min-width: 0;
	}
	.alert__body :global(p) {
		margin: 0;
	}
</style>
