<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		tone = 'neutral',
		children
	}: {
		tone?: 'neutral' | 'ok' | 'warn';
		children: Snippet;
	} = $props();
</script>

<span
	class="status-chip"
	class:status-chip--ok={tone === 'ok'}
	class:status-chip--warn={tone === 'warn'}
>
	{@render children()}
</span>

<style>
	.status-chip {
		display: inline-flex;
		align-items: center;
		border-radius: 999px;
		padding: 4px 10px;
		font-size: 0.75rem;
		font-weight: 700;
		background: var(--color-divider);
		color: var(--color-ink);
		white-space: nowrap;
	}

	.status-chip--ok {
		background: color-mix(in srgb, var(--color-pine) 12%, var(--color-paper));
		color: var(--color-pine);
		border: 1px solid color-mix(in srgb, var(--color-pine) 35%, transparent);
	}

	.status-chip--warn {
		background: color-mix(in srgb, var(--color-error) 12%, var(--color-paper));
		color: var(--color-error);
		border: 1px solid color-mix(in srgb, var(--color-error) 35%, transparent);
	}
</style>
