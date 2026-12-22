<script lang="ts">
	let {
		id,
		name,
		label,
		value = $bindable(''),
		options,
		onchange,
		invalid = false,
		describedBy
	}: {
		id: string;
		name: string;
		label: string;
		value?: string;
		options: Array<{ value: string; label: string }>;
		onchange?: (event: Event) => void;
		invalid?: boolean;
		describedBy?: string;
	} = $props();
</script>

<label class="admin-select" for={id}>
	{label}
	<select
		{id}
		{name}
		{onchange}
		bind:value
		aria-invalid={invalid || undefined}
		aria-describedby={describedBy}
	>
		{#each options as option (option.value)}
			<option value={option.value}>{option.label}</option>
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
		appearance: none;
		min-height: 44px;
		border-radius: var(--radius-md);
		border: 1px solid var(--color-stone);
		background: var(--color-paper);
		color: var(--color-ink);
		padding: 0 2.5rem 0 12px;
		background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='m3 6 5 5 5-5' fill='none' stroke='%23501F3B' stroke-width='2'/%3E%3C/svg%3E");
		background-repeat: no-repeat;
		background-size: 1rem;
		background-position: right 0.75rem center;
		font: inherit;
		font-weight: 500;
	}

	select:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
</style>
