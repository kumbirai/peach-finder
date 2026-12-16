<script lang="ts">
	let {
		id,
		label,
		name,
		value = $bindable(''),
		rows = 3,
		placeholder = '',
		error = '',
		description = '',
		disabled = false,
		required = false,
		maxLength = 500
	}: {
		id: string;
		label: string;
		name: string;
		value?: string;
		rows?: number;
		placeholder?: string;
		error?: string;
		description?: string;
		disabled?: boolean;
		required?: boolean;
		maxLength?: number;
	} = $props();

	const describedBy = $derived(
		[error ? `${id}-error` : '', description && !error ? `${id}-hint` : '', `${id}-count`]
			.filter(Boolean)
			.join(' ')
	);
</script>

<div class="field">
	<label class="label" for={id}>{label}</label>
	<textarea
		class="input"
		class:input-error={Boolean(error)}
		{id}
		{name}
		{rows}
		{placeholder}
		{disabled}
		{required}
		maxlength={maxLength}
		bind:value
		aria-invalid={error ? 'true' : undefined}
		aria-describedby={describedBy}></textarea>
	<p class="count" id={`${id}-count`}>{value.length} / {maxLength}</p>
	{#if description && !error}
		<p class="hint" id={`${id}-hint`}>{description}</p>
	{/if}
	{#if error}
		<p class="error" id={`${id}-error`} role="alert">{error}</p>
	{/if}
</div>

<style>
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--space-xs);
	}
	.label {
		font-family: var(--font-label-family);
		font-size: var(--font-label-size);
		font-weight: var(--font-label-weight);
		letter-spacing: var(--font-label-letter-spacing);
		color: var(--color-ink);
	}
	.input {
		background: var(--color-paper);
		border: 1px solid var(--color-stone);
		border-radius: var(--radius-md);
		padding: 16px var(--space-md);
		font-family: var(--font-body-family);
		font-size: var(--font-body-size);
		color: var(--color-ink);
		min-height: 6rem;
		resize: vertical;
	}
	.input:focus {
		border: 2px solid var(--color-peach-deep);
		outline: none;
		box-shadow: 0 0 0 3px var(--color-focus-ring);
	}
	.input-error {
		border-color: var(--color-error);
	}
	.input:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.count,
	.hint,
	.error {
		margin: 0;
		font-size: var(--font-label-size);
	}
	.count,
	.hint {
		color: var(--color-stone);
	}
	.error {
		color: var(--color-error);
	}
</style>
