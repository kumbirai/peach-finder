<script lang="ts">
	import Textarea from '$lib/components/Textarea.svelte';
	import { REASON_TEMPLATE_GROUP_LABEL } from '$lib/components/reason-template-group-label';

	let {
		id,
		name,
		label,
		value = $bindable(''),
		error = '',
		presets = [],
		maxLength = 500,
		previewLead = "They'll see:"
	}: {
		id: string;
		name: string;
		label: string;
		value?: string;
		error?: string;
		presets?: readonly string[];
		maxLength?: number;
		previewLead?: string;
	} = $props();

	function insertPreset(preset: string) {
		const next = value.trim() ? `${value.trim()} ${preset}` : preset;
		value = next.slice(0, maxLength);
	}
</script>

<div class="reason">
	{#if presets.length}
		<div class="presets" role="group" aria-label={REASON_TEMPLATE_GROUP_LABEL}>
			{#each presets as preset (preset)}
				<button type="button" class="preset" onclick={() => insertPreset(preset)}>{preset}</button>
			{/each}
		</div>
	{/if}
	<Textarea {id} {name} {label} bind:value {error} {maxLength} />
	{#if value.trim()}
		<p class="preview">
			<span class="preview-lead">{previewLead}</span>
			“{value.trim()}”
		</p>
	{/if}
</div>

<style>
	.reason {
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
	}
	.presets {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-xs);
	}
	.preset {
		min-height: 44px;
		padding: 8px 12px;
		border-radius: var(--radius-pill);
		border: 1px solid var(--color-stone);
		background: var(--color-paper);
		color: var(--color-ink);
		font: inherit;
		font-size: 0.875rem;
		cursor: pointer;
	}
	.preset:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.preview {
		margin: 0;
		padding: var(--space-sm) var(--space-md);
		border-radius: var(--radius-md);
		background: var(--color-blush);
		color: var(--color-ink);
		font-size: 0.9375rem;
	}
	.preview-lead {
		display: block;
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--color-stone);
		margin-bottom: 2px;
	}
</style>
