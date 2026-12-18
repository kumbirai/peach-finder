<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import EmptySearchState from '$lib/components/EmptySearchState.svelte';
	import ProviderCard from '$lib/components/ProviderCard.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';
	import type { AppliedIntent, RelaxationSuggestion, SearchCard } from '$lib/types/discovery';

	let {
		cards,
		totalCount,
		continuationPage,
		relaxedLabels,
		alternatives,
		enteredQuery,
		q,
		available,
		appliedIntents,
		relaxation,
		proximityLabel,
		localRadiusKm,
		clearQueryHref,
		clearEverythingHref,
		relaxationHref,
		visibleAppliedIntents,
		resultsSummary,
		isHomepageBrowse,
		searching = false,
		loadingMore = false,
		loadMoreError = '',
		continuationQuery,
		paginationHref,
		firstResultsHref,
		onLoadMore,
		allResultsShown = false,
		paginationEnd = $bindable<HTMLParagraphElement | undefined>(undefined)
	}: {
		cards: SearchCard[];
		totalCount: number;
		continuationPage: boolean;
		relaxedLabels: string[];
		alternatives: { withoutLabel: string; cards: SearchCard[] } | null;
		enteredQuery: string | null;
		q: string;
		available: boolean;
		appliedIntents: AppliedIntent[];
		relaxation: RelaxationSuggestion | null;
		proximityLabel: string | null;
		localRadiusKm: number;
		clearQueryHref: string;
		clearEverythingHref: string;
		relaxationHref: string | null;
		visibleAppliedIntents: AppliedIntent[];
		resultsSummary: string;
		isHomepageBrowse: boolean;
		searching?: boolean;
		loadingMore?: boolean;
		loadMoreError?: string;
		continuationQuery: string | null;
		paginationHref: (queryString: string) => string;
		firstResultsHref: string;
		onLoadMore?: (event: MouseEvent) => void;
		allResultsShown?: boolean;
		paginationEnd?: HTMLParagraphElement | undefined;
	} = $props();

	const availableCount = $derived(
		cards.filter((card) => !card.outsideLocalRadius && card.availability.state === 'available')
			.length
	);
	const showNobodyAvailableNote = $derived(
		!continuationPage && !available && cards.length > 0 && availableCount === 0
	);
	const showPagination = $derived(
		Boolean(continuationQuery) || continuationPage || allResultsShown
	);
</script>

{#if searching}
	<div class="grid">
		{#each Array(3) as _, i (i)}
			<Skeleton lines={4} />
		{/each}
	</div>
{:else if cards.length === 0 && continuationPage}
	<p class="results-summary" role="status">No more therapists match this search.</p>
{:else if cards.length === 0}
	<EmptySearchState
		query={q}
		{clearQueryHref}
		{clearEverythingHref}
		appliedIntents={proximityLabel ? visibleAppliedIntents : appliedIntents}
		relaxationActionLabel={relaxation?.actionLabel ?? null}
		{relaxationHref}
	/>
	{#if alternatives}
		<section class="alternatives" aria-labelledby="alternatives-heading">
			<h2 class="section-label" id="alternatives-heading">
				Close matches without {alternatives.withoutLabel}
			</h2>
			<div class="grid">
				{#each alternatives.cards as card (card.providerProfileId)}
					<ProviderCard {card} />
				{/each}
			</div>
		</section>
	{/if}
{:else}
	{#if relaxedLabels.length > 0}
		<p class="relaxed-notice" role="status" data-testid="relaxed-search-notice">
			No exact matches for “{enteredQuery}”. Showing results without
			<strong>{relaxedLabels.join(' or ')}</strong>.
		</p>
	{/if}
	<p class="results-summary label" role="status">
		{resultsSummary}
	</p>
	{#if showNobodyAvailableNote}
		<p class="nobody-available" data-testid="nobody-available-note">
			No one is marked available right now. These therapists have been active recently — send a
			message and they'll see it when they're next online.
		</p>
	{/if}
	{#if proximityLabel && !continuationPage && cards[0]?.outsideLocalRadius}
		<p class="results-summary" role="status">
			No matching therapists within {localRadiusKm} km. Showing therapists farther away.
		</p>
	{/if}
	<div class="grid">
		{#each cards as card, index (card.providerProfileId)}
			{#if card.outsideLocalRadius}
				{#if !cards[index - 1]?.outsideLocalRadius}
					<h2 class="section-label section-label--rest">Farther away</h2>
				{/if}
			{:else if proximityLabel || (isHomepageBrowse && availableCount > 0)}
				{#if index === 0 && availableCount > 0}
					<h2 class="section-label">
						{availableCount} available now{proximityLabel ? ' nearby' : ''}
					</h2>
				{:else if index === availableCount}
					<h2 class="section-label" class:section-label--rest={index > 0}>
						{index > 0 ? 'More therapists' : 'Therapists'}{proximityLabel ? ' nearby' : ''}
					</h2>
				{/if}
			{/if}
			<ProviderCard {card} />
		{/each}
	</div>
{/if}
{#if showPagination}
	<nav class="pagination" aria-label="Search results pages">
		{#if loadMoreError}
			<p role="alert">{loadMoreError}</p>
		{/if}
		{#if continuationPage}
			<Button variant="ghost" href={firstResultsHref}>First results</Button>
		{/if}
		{#if continuationQuery}
			{#if onLoadMore}
				<Button
					variant="secondary"
					href={paginationHref(continuationQuery)}
					disabled={loadingMore}
					onclick={onLoadMore}
				>
					{loadingMore ? 'Loading…' : 'Show more therapists'}
				</Button>
			{:else}
				<Button
					variant="secondary"
					href={paginationHref(continuationQuery)}
					disabled={loadingMore}
				>
					{loadingMore ? 'Loading…' : 'Show more therapists'}
				</Button>
			{/if}
		{:else if allResultsShown}
			<p role="status" tabindex="-1" bind:this={paginationEnd}>All results shown</p>
		{/if}
	</nav>
{/if}

<style>
	.grid {
		display: grid;
		gap: var(--space-lg);
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
	}
	.section-label {
		grid-column: 1 / -1;
		font-family: var(--font-body-family);
		font-weight: 600;
		font-size: 1.125rem;
		color: var(--color-ink);
		margin: 0;
	}
	.alternatives {
		display: grid;
		gap: var(--space-md);
	}
	.section-label--rest {
		margin-top: var(--space-sm);
		padding-top: var(--space-lg);
		border-top: 1px solid var(--color-divider);
		color: var(--color-stone);
	}
	.results-summary {
		color: var(--color-stone);
		margin: 0;
	}
	.relaxed-notice,
	.nobody-available {
		margin: 0;
		padding: var(--space-sm) var(--space-md);
		border-radius: var(--radius-md);
		background: var(--color-blush);
		color: var(--color-ink);
		line-height: 1.5;
	}
	.pagination {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
	}
</style>