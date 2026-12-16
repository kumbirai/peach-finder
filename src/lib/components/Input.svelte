<script lang="ts">
	let {
		id,
		label,
		name,
		value = $bindable(''),
		type = 'text',
		placeholder = '',
		error = '',
		description = '',
		invalid = false,
		disabled = false,
		autocomplete,
		inputmode,
		revealable = false,
		required = false,
		maxLength,
		pattern,
		onInput,
		onBlur
	}: {
		id: string;
		label: string;
		name: string;
		value?: string;
		type?: 'text' | 'email' | 'password' | 'search' | 'tel' | 'date';
		placeholder?: string;
		error?: string;
		description?: string;
		/** Highlight as invalid without rendering per-field text, e.g. when a
		 * shared error message above the form already covers several fields. */
		invalid?: boolean;
		disabled?: boolean;
		autocomplete?:
			| 'on'
			| 'off'
			| 'name'
			| 'email'
			| 'username'
			| 'tel'
			| 'current-password'
			| 'new-password'
			| 'one-time-code';
		inputmode?: 'numeric' | 'decimal' | 'text';
		/** For passwords: adds a Show/Hide control so people can check what they typed (M-22). */
		revealable?: boolean;
		required?: boolean;
		maxLength?: number;
		pattern?: string;
		onInput?: (event: Event) => void;
		onBlur?: (event: FocusEvent) => void;
	} = $props();

	let revealed = $state(false);
	const inputType = $derived(type === 'password' && revealable && revealed ? 'text' : type);
	const describedBy = $derived(error ? `${id}-error` : description ? `${id}-hint` : undefined);
</script>

<div class="field">
	<label class="label" for={id}>{label}</label>
	<div class="control" class:control--revealable={type === 'password' && revealable}>
		<input
			class="input"
			class:input-error={Boolean(error) || invalid}
			{id}
			{name}
			type={inputType}
			{placeholder}
			{disabled}
			{autocomplete}
			{inputmode}
			{required}
			maxlength={maxLength}
			{pattern}
			oninput={onInput}
			onblur={onBlur}
			bind:value
			aria-invalid={error || invalid ? 'true' : undefined}
			aria-describedby={describedBy}
		/>
		{#if type === 'password' && revealable}
			<button
				type="button"
				class="reveal"
				aria-controls={id}
				aria-pressed={revealed}
				{disabled}
				onclick={() => (revealed = !revealed)}
			>
				{revealed ? 'Hide' : 'Show'}
				<span class="visually-hidden">password</span>
			</button>
		{/if}
	</div>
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
	.control {
		position: relative;
		display: grid;
	}
	.control--revealable .input {
		padding-right: 5rem;
	}
	.reveal {
		position: absolute;
		top: 50%;
		right: var(--space-xs);
		transform: translateY(-50%);
		min-width: 44px;
		min-height: 44px;
		padding: 0 var(--space-sm);
		border: none;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--color-peach-deep);
		font-family: var(--font-label-family);
		font-size: var(--font-label-size);
		font-weight: 600;
		cursor: pointer;
	}
	.reveal:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.input {
		background: var(--color-paper);
		border: 1px solid var(--color-stone);
		border-radius: var(--radius-md);
		padding: 16px var(--space-md);
		font-family: var(--font-body-family);
		font-size: var(--font-body-size);
		color: var(--color-ink);
		min-height: 48px;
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
	.hint {
		margin: 0;
		color: var(--color-stone);
		font-size: var(--font-label-size);
	}
	.error {
		margin: 0;
		color: var(--color-error);
		font-size: var(--font-label-size);
	}
</style>
