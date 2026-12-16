<script lang="ts">
	let {
		id,
		label,
		value = $bindable(''),
		disabled = false,
		rows = 2
	}: {
		id: string;
		label: string;
		value?: string;
		disabled?: boolean;
		/** Starting height in lines; the field still grows with the draft. */
		rows?: number;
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
	<textarea {id} name="body" {rows} maxlength="4000" {disabled} bind:value use:fitDraft={value}
	></textarea>
</div>

<style>
	.field {
		display: grid;
		min-width: 0;
		gap: var(--space-xs);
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
