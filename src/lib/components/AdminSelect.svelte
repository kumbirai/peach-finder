<script lang="ts">
	let {
		id,
		name,
		label,
		value = '',
		options,
		onchange
	}: {
		id: string;
		name: string;
		label: string;
		value?: string;
		options: Array<{ value: string; label: string }>;
		onchange?: (event: Event) => void;
	} = $props();
</script>

<label class="admin-select" for={id}>
	{label}
	<select {id} {name} {onchange}>
		{#each options as option (option.value)}
			<option value={option.value} selected={option.value === value}>{option.label}</option>
		{/each}
	</select>
</label>

<style>
	.admin-select {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
		font-size: 0.8125rem;
		font-weight: 700;
		color: var(--color-stone);
	}

	select {
		min-height: 44px;
		border-radius: var(--radius-md);
		border: 1px solid var(--color-stone);
		background: var(--color-paper);
		color: var(--color-ink);
		padding: 0 12px;
		font: inherit;
		font-weight: 500;
	}

	select:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
</style>
