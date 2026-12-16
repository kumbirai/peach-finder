<script lang="ts">
	import Chip from '$lib/components/Chip.svelte';
	import {
		DISCOVERY_MANUAL_FILTER_CHIPS,
		isManualFilterActive,
		manualFilterIntentKey
	} from '$lib/manual-filters';

	let {
		verified = false,
		available = false,
		langs = [],
		minRating = null,
		minReviews = null,
		priceMax = null,
		manualFilterHrefs = {},
		availableToggleHref = '/'
	}: {
		verified?: boolean;
		available?: boolean;
		langs?: string[];
		minRating?: number | null;
		minReviews?: number | null;
		priceMax?: number | null;
		manualFilterHrefs?: Record<string, string>;
		availableToggleHref?: string;
	} = $props();

	const filterState = $derived({
		q: '',
		verified,
		available,
		langs,
		tags: [] as string[],
		minRating,
		minReviews,
		priceMin: null,
		priceMax,
		near: false,
		lat: null,
		lng: null,
		areaSlug: null
	});
</script>

<div class="filters" role="group" aria-label="Search filters">
	{#each DISCOVERY_MANUAL_FILTER_CHIPS as chip (chip.kind + (chip.kind === 'lang' ? chip.code : chip.kind === 'priceMax' ? chip.cents : chip.kind === 'minRating' ? chip.value : ''))}
		{@const active = isManualFilterActive(chip, filterState)}
		{@const intentKey = manualFilterIntentKey(chip)}
		<Chip
			selected={active}
			label={chip.label}
			{intentKey}
			href={manualFilterHrefs[intentKey] ?? '/'}
		>
			{chip.label}
		</Chip>
	{/each}
	<Chip selected={available} label="Available now" intentKey="available" href={availableToggleHref}>
		Available now
	</Chip>
</div>

<style>
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
	}
</style>
