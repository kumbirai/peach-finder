<script lang="ts">
	let {
		count,
		label = 'unread',
		variant = 'inline',
		decorative = false
	}: {
		count: number;
		label?: string;
		/** `icon` pins a compact count to the top-right of a tab icon (P-07). */
		variant?: 'inline' | 'icon';
		/** When true, counts are visual only; the parent link supplies `aria-label`. */
		decorative?: boolean;
	} = $props();

	const cap = $derived(variant === 'icon' ? 9 : 99);
	const visible = $derived(count > 0);
	const display = $derived(count > cap ? `${cap}+` : String(count));
	const accessibleLabel = $derived(
		count > cap ? `${display} ${label} (${count} total)` : `${display} ${label}`
	);
</script>

{#if visible}
	<span
		class="unread-badge unread-badge--{variant}"
		data-testid="unread-badge"
		aria-hidden={decorative ? 'true' : undefined}
	>
		{#if variant === 'inline'}
			<span class="unread-dot" aria-hidden="true"></span>
		{/if}
		<span class="unread-count label" aria-hidden="true">{display}</span>
		{#if !decorative}
			<span class="visually-hidden">{accessibleLabel}</span>
		{/if}
	</span>
{/if}

<style>
	.unread-badge {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		flex-shrink: 0;
		min-height: 18px;
		padding: 0 6px;
		border-radius: var(--radius-pill);
		background: var(--color-peach-deep);
		box-shadow: 0 0 0 2px var(--color-cream);
	}
	.unread-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--color-peach-deep);
	}
	.unread-count {
		color: var(--color-paper);
		font-size: 0.6875rem;
		font-weight: 700;
		min-width: 1ch;
	}
	.unread-badge--icon {
		position: absolute;
		top: -5px;
		right: -12px;
		min-width: 18px;
		height: 18px;
		padding: 0 5px;
		justify-content: center;
		border-radius: var(--radius-pill);
		background: var(--color-peach-deep);
		box-shadow: 0 0 0 2px var(--color-paper);
	}
	.unread-badge--icon .unread-count {
		color: var(--color-paper);
		font-size: 0.6875rem;
		line-height: 1;
	}
</style>
