<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import EmptySearchState from '$lib/components/EmptySearchState.svelte';
	import ProviderCard from '$lib/components/ProviderCard.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';
	import type { AppliedIntent, RelaxationSuggestion, SearchCard } from '$lib/types/discovery';

	function buildEmptyRecoveryLinks(
		intents: AppliedIntent[],
		relaxationHref: string | null,
		relaxationLabel: string | null
	): Array<{ label: string; href: string }> {
		const links: Array<{ label: string; href: string }> = [];
		const area = intents.find((intent) => intent.key.startsWith('area:'));
		if (area && relaxationHref && relaxationLabel) {
			links.push({ label: relaxationLabel, href: relaxationHref });
		}
		return links;
	}

	let {
		cards,
		totalCount: _totalCount,
		continuationPage,
		relaxedLabels,
		alternatives,
		fallbackCards,
		serviceSuggestions,
		enteredQuery,
		q,
		available,
		appliedIntents,
		relaxation,
		proximityLabel,
		localRadiusKm: _localRadiusKm,
		clearQueryHref,
		clearEverythingHref,
		relaxationHref,
		visibleAppliedIntents,
		resultsSummary,
		localMatchCount = null,
		searchAnotherAreaHref = null,
		availableTotalCount = null,
		isHomepageBrowse,
		searching = false,
		loadingMore = false,
		loadMoreError = '',
		continuationQuery,
		paginationHref,
		firstResultsHref,
		editSearchHref = null,
		onLoadMore,
		allResultsShown = false,
		paginationEnd = $bindable<HTMLParagraphElement | undefined>(undefined)
	}: {
		cards: SearchCard[];
		totalCount: number;
		continuationPage: boolean;
		relaxedLabels: string[];
		alternatives: { withoutLabel: string; cards: SearchCard[] } | null;
		fallbackCards: SearchCard[];
		serviceSuggestions: string[];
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
		localMatchCount?: number | null;
		searchAnotherAreaHref?: string | null;
		availableTotalCount?: number | null;
		isHomepageBrowse: boolean;
		searching?: boolean;
		loadingMore?: boolean;
		loadMoreError?: string;
		continuationQuery: string | null;
		paginationHref: (queryString: string) => string;
		firstResultsHref: string;
		editSearchHref?: string | null;
		onLoadMore?: (event: MouseEvent) => void;
		allResultsShown?: boolean;
		paginationEnd?: HTMLParagraphElement | undefined;
	} = $props();

	const availableOnPage = $derived(
		cards.filter((card) => !card.outsideLocalRadius && card.availability.state === 'available')
			.length
	);
	const availableHeadingCount = $derived(
		availableTotalCount != null ? availableTotalCount : availableOnPage
	);
	const showNobodyAvailableNote = $derived(
		!continuationPage && !available && cards.length > 0 && availableOnPage === 0
	);
	const showSearchAnotherArea = $derived(
		Boolean(
			proximityLabel &&
			searchAnotherAreaHref &&
			localMatchCount != null &&
			(cards.length === 0 || localMatchCount < 3)
		)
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
		{editSearchHref}
		recoveryLinks={buildEmptyRecoveryLinks(
			appliedIntents,
			relaxationHref,
			relaxation?.actionLabel ?? null
		)}
		appliedIntents={proximityLabel ? visibleAppliedIntents : appliedIntents}
		relaxationActionLabel={relaxation?.actionLabel ?? null}
		{relaxationHref}
	/>
	{#if serviceSuggestions.length > 0 && q}
		<p class="suggestion-links">
			Try a service: {#each serviceSuggestions as term, index (term)}<a
					href="/?q={encodeURIComponent(term)}"
				>
					{term}
				</a>{index < serviceSuggestions.length - 1 ? ', ' : ''}{/each}
		</p>
	{/if}
	{#if fallbackCards.length > 0}
		<section class="alternatives" aria-labelledby="available-fallback-heading">
			<h2 class="section-label" id="available-fallback-heading">Available now near you</h2>
			<div class="grid">
				{#each fallbackCards as card (card.providerProfileId)}<ProviderCard {card} />{/each}
			</div>
		</section>
	{/if}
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
	<div class="results-status" data-testid="discovery-results-status">
		<p class="results-summary label" role="status">
			{resultsSummary}
		</p>
		{#if showSearchAnotherArea}
			<a class="text-link area-recovery" href={searchAnotherAreaHref}>Search another area</a>
		{/if}
	</div>
	{#if showNobodyAvailableNote}
		<p class="nobody-available" data-testid="nobody-available-note">
			{proximityLabel
				? 'No nearby therapists are marked available right now.'
				: 'No therapists in these results are marked available right now.'}
			You can still send a message for later.
		</p>
	{/if}
	<div class="grid">
		{#each cards as card, index (card.providerProfileId)}
			{#if card.outsideLocalRadius}
				{#if !cards[index - 1]?.outsideLocalRadius}
					<h2 class="section-label section-label--rest">Farther away</h2>
				{/if}
			{:else if proximityLabel || (isHomepageBrowse && availableHeadingCount > 0)}
				{#if index === 0 && availableOnPage > 0}
					<h2 class="section-label">
						{availableHeadingCount} available now{proximityLabel ? ' nearby' : ''}
					</h2>
				{:else if index === availableOnPage && availableOnPage > 0}
					<h2 class="section-label section-label--rest">
						More therapists{proximityLabel ? ' nearby' : ''}
					</h2>
				{:else if index === 0 && availableOnPage === 0 && isHomepageBrowse}
					<h2 class="section-label">More therapists</h2>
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
				<Button variant="secondary" href={paginationHref(continuationQuery)} disabled={loadingMore}>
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
	.grid:has(> :global(article:only-of-type)) {
		grid-template-columns: minmax(0, 22rem);
	}
	.section-label {
		grid-column: 1 / -1;
		font-family: var(--font-body-family);
		font-weight: 600;
		font-size: 1.125rem;
		color: var(--color-ink);
		margin: 0;
	}
	.suggestion-links {
		margin: 0;
		color: var(--color-stone);
	}
	.suggestion-links a {
		color: var(--color-ink);
		font-weight: 600;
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
	.results-status {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-sm) var(--space-md);
	}
	.results-summary {
		color: var(--color-stone);
		margin: 0;
		flex: 1 1 12rem;
	}
	.area-recovery {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		font-weight: 600;
		white-space: nowrap;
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
