<script lang="ts">
	let {
		id,
		label,
		value = $bindable(''),
		disabled = false,
		rows = 2,
		error = null,
		onSubmitShortcut
	}: {
		id: string;
		label: string;
		value?: string;
		disabled?: boolean;
		/** Starting height in lines; the field still grows with the draft. */
		rows?: number;
		error?: string | null;
		onSubmitShortcut?: () => void;
	} = $props();

	function fitDraft(node: HTMLTextAreaElement, _value: string) {
		function resize() {
			node.style.height = 'auto';
			node.style.height = `${node.scrollHeight + node.offsetHeight - node.clientHeight}px`;
		}

		resize();
		return { update: resize };
	}
</script>

<div class="field">
	<label class="label" for={id}>{label}</label>
	<textarea
		{id}
		name="body"
		{rows}
		maxlength="4000"
		{disabled}
		bind:value
		onkeydown={(event) => {
			if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
				event.preventDefault();
				onSubmitShortcut?.();
			}
		}}
		use:fitDraft={value}
		aria-invalid={error ? 'true' : undefined}
		aria-describedby={error ? `${id}-error` : undefined}></textarea>
	{#if error}<p id="{id}-error" class="field-error label" role="alert">{error}</p>{/if}
</div>

<style>
	.field {
		display: grid;
		min-width: 0;
		gap: var(--space-xs);
	}
	.field-error {
		margin: 0;
		color: var(--color-error);
	}
	textarea {
		width: 100%;
		max-height: 12rem;
		padding: var(--space-sm) var(--space-md);
		border: 1px solid var(--color-stone);
		border-radius: var(--radius-md);
		background: var(--color-paper);
		color: var(--color-ink);
		font: inherit;
		resize: none;
	}
	textarea:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
</style>
