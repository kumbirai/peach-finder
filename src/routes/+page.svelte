<script lang="ts">
	import { browser } from '$app/env';
	import { onMount, tick } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import Button from '$lib/components/Button.svelte';
	import EmptySearchState from '$lib/components/EmptySearchState.svelte';
	import NearMeControl from '$lib/components/NearMeControl.svelte';
	import ProviderCard from '$lib/components/ProviderCard.svelte';
	import RecentSearches from '$lib/components/RecentSearches.svelte';
	import SearchBar from '$lib/components/SearchBar.svelte';
	import SearchFilters from '$lib/components/SearchFilters.svelte';
	import Skeleton from '$lib/components/Skeleton.svelte';
	import {
		DISCOVERY_MANUAL_FILTER_CHIPS,
		isManualFilterActive,
		manualFilterIntentKey,
		toggleManualFilter,
		visibleDerivedIntents
	} from '$lib/manual-filters';
	import { DEVICE_AREA_HINTS, requestCurrentAreaSlug } from '$lib/discovery/device-area';
	import {
		continuationForFingerprint,
		type DiscoveryContinuation
	} from '$lib/discovery/continuation-history';
	import {
		buildRecentSearchLabel,
		clearRecentSearches,
		isSaveableSearchState,
		loadRecentSearches,
		removeRecentSearch,
		saveRecentSearch,
		stateFingerprint,
		type RecentSearchEntry
	} from '$lib/recent-searches';
	import {
		hasResultFilters,
		removeIntentFromState,
		structuredQueryToParams,
		type SearchUrlState
	} from '$lib/search-url';
	import type { AppliedIntent, RelaxationSuggestion, SearchCard } from '$lib/types/discovery';

	const DISCOVERY_REFRESH_MS = 60_000;

	let {
		data
	}: {
		data: {
			cards: SearchCard[];
			nextCursor: string | null;
			totalCount: number;
			continuationPage: boolean;
			relaxedLabels: string[];
			alternatives: { withoutLabel: string; cards: SearchCard[] } | null;
			enteredQuery: string | null;
			appliedIntents: AppliedIntent[];
			q: string;
			verified: boolean;
			available: boolean;
			langs: string[];
			tags: string[];
			minRating: number | null;
			minReviews: number | null;
			priceMin: number | null;
			priceMax: number | null;
			near: boolean;
			nearDisabled: boolean;
			lat: number | null;
			lng: number | null;
			areaSlug: string | null;
			proximityLabel: string | null;
			localRadiusKm: number;
			pageLimit: number | null;
			relaxation: RelaxationSuggestion | null;
		};
	} = $props();

	let searching = $state(false);
	let recentSearches = $state<RecentSearchEntry[]>([]);
	let locationNotice = $state('');
	let restoredFor = $state<string | null>(null);
	let automaticSearchFingerprint: string | null = null;

	const pageSearchState = $derived.by((): SearchUrlState => ({
		q: data.q,
		verified: data.verified,
		available: data.available,
		langs: data.langs,
		tags: data.tags,
		minRating: data.minRating,
		minReviews: data.minReviews,
		priceMin: data.priceMin,
		priceMax: data.priceMax,
		near: data.near,
		nearDisabled: data.nearDisabled,
		lat: data.lat,
		lng: data.lng,
		areaSlug: data.areaSlug,
		enteredQuery: data.enteredQuery
	}));

	function syncRecentSearchesFromPage() {
		if (!browser) return;
		const state = pageSearchState;
		const intents = data.appliedIntents;
		if (isSaveableSearchState(state) && stateFingerprint(state) !== automaticSearchFingerprint) {
			const label = data.proximityLabel
				? buildRecentSearchLabel(state, intents).replaceAll('Near me', data.proximityLabel)
				: buildRecentSearchLabel(state, intents);
			recentSearches = saveRecentSearch(state, label);
			return;
		}
		recentSearches = loadRecentSearches();
	}

	$effect(() => {
		syncRecentSearchesFromPage();
	});

	function handleRemoveRecentSearch(id: string) {
		recentSearches = removeRecentSearch(id);
	}

	function handleClearRecentSearches() {
		clearRecentSearches();
		recentSearches = [];
	}

	let continuation = $state.raw<{
		source: typeof data;
		cards: SearchCard[];
		cursor: string | null;
	} | null>(null);
	let loadingMore = $state(false);
	let loadMoreError = $state('');
	let pageRequest: AbortController | undefined;
	let paginationEnd = $state<HTMLParagraphElement>();
	const cards = $derived(
		continuation?.source === data ? [...data.cards, ...continuation.cards] : data.cards
	);
	const nextCursor = $derived(
		continuation?.source === data ? continuation.cursor : data.nextCursor
	);

	const continuationQuery = $derived.by(() => {
		if (!nextCursor) return null;
		const params = structuredQueryToParams(pageSearchState);
		params.set('cursor', nextCursor);
		if (data.pageLimit != null) params.set('limit', String(data.pageLimit));
		return params.toString();
	});

	$effect(() => {
		void stateFingerprint(pageSearchState);
		loadMoreError = '';
		return () => pageRequest?.abort();
	});

	async function loadMore(event: MouseEvent) {
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
			return;
		}
		event.preventDefault();
		if (!continuationQuery || loadingMore) return;
		const trigger = event.currentTarget;
		const source = data;
		const previousCards = continuation?.source === source ? continuation.cards : [];
		const request = new AbortController();
		pageRequest = request;
		loadingMore = true;
		loadMoreError = '';
		try {
			const response = await fetch(`/api/discovery/search?${continuationQuery}`, {
				signal: request.signal
			});
			if (!response.ok) throw new Error('Search request failed');
			const result: { data: SearchCard[]; meta: { nextCursor: string | null } } =
				await response.json();
			if (data !== source || request.signal.aborted) return;
			const seen = new Set(cards.map((card) => card.providerProfileId));
			const added = result.data.filter((card) => !seen.has(card.providerProfileId));
			const transferFocus = document.activeElement === trigger;
			const snapshot: DiscoveryContinuation = {
				fingerprint: stateFingerprint(pageSearchState),
				extraCards: [...previousCards, ...added],
				nextCursor: result.meta.nextCursor,
				focusId: added[0]?.providerProfileId ?? null
			};
			restoredFor = snapshot.fingerprint;
			continuation = {
				source,
				cards: snapshot.extraCards,
				cursor: snapshot.nextCursor
			};
			await goto(page.url.href, {
				replace: true,
				shallow: true,
				state: { discoveryContinuation: snapshot }
			});
			if (transferFocus) {
				await tick();
				const firstAdded = added[0];
				if (firstAdded) {
					document.getElementById(`search-result-${firstAdded.providerProfileId}`)?.focus();
				} else if (!result.meta.nextCursor) {
					paginationEnd?.focus();
				}
			}
		} catch {
			if (data === source && !request.signal.aborted) {
				loadMoreError = 'Could not load more therapists. Try again.';
			}
		} finally {
			loadingMore = false;
		}
	}

	const visibleAppliedIntents = $derived(
		data.appliedIntents.filter((intent) => intent.key !== 'near' && !intent.key.startsWith('area:'))
	);
	/** Parsed or URL filters that no quick-filter chip already represents, e.g. service tags. */
	const derivedSummaryIntents = $derived(
		visibleDerivedIntents(visibleAppliedIntents, pageSearchState)
	);
	const activeManualChips = $derived(
		DISCOVERY_MANUAL_FILTER_CHIPS.filter((chip) => isManualFilterActive(chip, pageSearchState))
	);
	const summaryChipCount = $derived(
		derivedSummaryIntents.length + activeManualChips.length + (data.available ? 1 : 0)
	);
	const orphanProximity = $derived(
		!data.proximityLabel &&
			(data.near || data.lat != null || data.lng != null || data.areaSlug != null)
	);
	const clearProximityHref = $derived(hrefForState(removeIntentFromState(pageSearchState, 'near')));
	const resetFiltersHref = $derived(
		hrefForState({
			...pageSearchState,
			enteredQuery: null,
			verified: false,
			available: false,
			langs: [],
			tags: [],
			minRating: null,
			minReviews: null,
			priceMin: null,
			priceMax: null
		})
	);
	const isHomepageBrowse = $derived(!data.q && !hasResultFilters(pageSearchState));
	const useLocationByDefault = $derived(
		!data.continuationPage &&
			!page.state.discoveryContinuation &&
			!data.nearDisabled &&
			!data.proximityLabel &&
			!data.areaSlug &&
			data.lat == null &&
			data.lng == null
	);
	const resultsSummary = $derived.by(() => {
		const noun = data.totalCount === 1 ? 'therapist' : 'therapists';
		const shown = Math.min(cards.length, data.totalCount);
		const label = data.proximityLabel;
		const scope = label ? ` ${label.charAt(0).toLowerCase()}${label.slice(1)}` : '';
		return `Showing ${shown} of ${data.totalCount} ${noun}${scope}`;
	});
	const availableCount = $derived(
		cards.filter((card) => !card.outsideLocalRadius && card.availability.state === 'available')
			.length
	);
	const showNobodyAvailableNote = $derived(
		!data.continuationPage && !data.available && cards.length > 0 && availableCount === 0
	);

	$effect(() => {
		if (!browser) return;
		const fingerprint = stateFingerprint(pageSearchState);
		const saved = continuationForFingerprint(page.state.discoveryContinuation, fingerprint);
		if (!saved) return;
		if (restoredFor === fingerprint && continuation?.source === data) return;
		restoredFor = fingerprint;
		continuation = { source: data, cards: saved.extraCards, cursor: saved.nextCursor };
		const focusId = saved.focusId;
		if (!focusId) return;
		void tick().then(() => {
			document.getElementById(`search-result-${focusId}`)?.focus();
		});
	});

	async function requestFreshFix(entry: RecentSearchEntry) {
		locationNotice = 'Locating your position…';
		const result = await requestCurrentAreaSlug();
		if (!result.ok) {
			locationNotice = DEVICE_AREA_HINTS[result.reason];
			return;
		}
		locationNotice = '';
		await goto(hrefForState({ ...entry.state, near: true, areaSlug: result.areaSlug }));
	}

	async function applyArea(areaSlug: string, automatic: boolean) {
		const params = structuredQueryToParams({
			...pageSearchState,
			near: true,
			nearDisabled: false,
			areaSlug
		});
		automaticSearchFingerprint = automatic ? params.toString() : null;
		if (data.pageLimit != null) params.set('limit', String(data.pageLimit));
		await goto(`/?${params}`, {
			replace: automatic,
			reset: !automatic
		});
	}

	async function submitSearch(q: string) {
		searching = true;
		// New words replace the previous search text; parsing them happens on the server.
		const params = structuredQueryToParams({ ...pageSearchState, q: '', enteredQuery: null });
		const trimmed = q.trim();
		if (trimmed) params.set('q', trimmed);
		else params.delete('q');
		try {
			await goto(params.toString() ? `/?${params.toString()}` : '/');
		} finally {
			searching = false;
		}
	}

	function hrefForState(state: SearchUrlState): string {
		const params = structuredQueryToParams(state);
		return params.toString() ? `/?${params.toString()}` : '/';
	}

	const manualFilterHrefs = $derived.by(() => {
		const state = pageSearchState;
		return Object.fromEntries(
			DISCOVERY_MANUAL_FILTER_CHIPS.map((chip) => [
				manualFilterIntentKey(chip),
				hrefForState(toggleManualFilter(chip, state))
			])
		);
	});
	const availableToggleHref = $derived.by(() => {
		const state = pageSearchState;
		return hrefForState({
			...state,
			available: !state.available,
			enteredQuery: state.available ? null : (state.enteredQuery ?? null)
		});
	});

	const intentHrefs = $derived(
		Object.fromEntries(
			visibleAppliedIntents.map((intent) => [
				intent.key,
				hrefForState(removeIntentFromState(pageSearchState, intent.key))
			])
		)
	);
	const relaxationHref = $derived(
		data.relaxation
			? hrefForState(removeIntentFromState(pageSearchState, data.relaxation.intentKey))
			: null
	);

	onMount(() => {
		const timer = window.setInterval(() => {
			if (
				isHomepageBrowse &&
				!data.continuationPage &&
				continuation?.source !== data &&
				!loadingMore
			) {
				void invalidateAll();
			}
		}, DISCOVERY_REFRESH_MS);
		return () => window.clearInterval(timer);
	});
</script>

{#snippet discoveryFilters()}
	<SearchFilters
		verified={data.verified}
		available={data.available}
		langs={data.langs}
		minRating={data.minRating}
		minReviews={data.minReviews}
		priceMax={data.priceMax}
		{manualFilterHrefs}
		{availableToggleHref}
	/>
{/snippet}

<svelte:head>
	<title>Find a massage therapist near you — Peach Finder</title>
	<meta
		name="description"
		content="Browse available massage therapists near you. No sign-in required to search and view profiles."
	/>
</svelte:head>

<main class="page">
	<section class="discover-intro">
		<h1 class="display">Find a massage therapist, right now.</h1>
	</section>

	<div class="search-sticky">
		{#key data.enteredQuery ?? data.q}
			<SearchBar
				compact
				value={data.enteredQuery ?? data.q}
				filters={[...structuredQueryToParams({ ...pageSearchState, q: '', enteredQuery: null })]}
				onSearch={submitSearch}
			/>
		{/key}
	</div>

	{#if summaryChipCount > 0}
		<div class="applied-filters" data-testid="applied-filter-summary" aria-label="Active filters">
			{#each derivedSummaryIntents as intent (intent.key)}
				<a class="applied-chip" href={intentHrefs[intent.key] ?? '/'}>
					{intent.label}
					<span class="sr-only">, remove filter</span>
				</a>
			{/each}
			{#each activeManualChips as chip (manualFilterIntentKey(chip))}
				<a class="applied-chip" href={manualFilterHrefs[manualFilterIntentKey(chip)] ?? '/'}>
					{chip.label}
					<span class="sr-only">, remove filter</span>
				</a>
			{/each}
			{#if data.available}
				<a class="applied-chip" href={availableToggleHref}>
					Available now
					<span class="sr-only">, remove filter</span>
				</a>
			{/if}
			{#if summaryChipCount > 1}
				<a class="applied-chip applied-chip--clear" href={resetFiltersHref}> Clear all </a>
			{/if}
		</div>
	{/if}

	<div class="search-options">
		<NearMeControl
			proximityLabel={data.proximityLabel}
			{orphanProximity}
			{clearProximityHref}
			{useLocationByDefault}
			onAreaChange={applyArea}
		/>

		<div class="filters-desktop" data-testid="desktop-filter-panel">
			{@render discoveryFilters()}
		</div>
		<details class="filter-drawer filters-mobile" data-testid="mobile-filter-drawer">
			<summary class="filter-drawer__summary label">Filters</summary>
			{@render discoveryFilters()}
		</details>
	</div>

	{#if isHomepageBrowse && recentSearches.length > 0}
		<RecentSearches
			entries={recentSearches}
			onRemove={handleRemoveRecentSearch}
			onClearAll={handleClearRecentSearches}
			onRequestFreshFix={requestFreshFix}
		/>
		{#if locationNotice}
			<p class="results-summary" role="status">{locationNotice}</p>
		{/if}
	{/if}

	{#if searching}
		<div class="grid">
			{#each Array(3) as _, i (i)}
				<Skeleton lines={4} />
			{/each}
		</div>
	{:else if data.cards.length === 0 && data.continuationPage}
		<p class="results-summary" role="status">No more therapists match this search.</p>
	{:else if data.cards.length === 0}
		<EmptySearchState
			query={data.q}
			clearQueryHref={hrefForState({ ...pageSearchState, q: '' })}
			clearEverythingHref="/"
			appliedIntents={data.proximityLabel ? visibleAppliedIntents : data.appliedIntents}
			relaxationActionLabel={data.relaxation?.actionLabel ?? null}
			{relaxationHref}
		/>
		{#if data.alternatives}
			<section class="alternatives" aria-labelledby="alternatives-heading">
				<h2 class="section-label" id="alternatives-heading">
					Close matches without {data.alternatives.withoutLabel}
				</h2>
				<div class="grid">
					{#each data.alternatives.cards as card (card.providerProfileId)}
						<ProviderCard {card} />
					{/each}
				</div>
			</section>
		{/if}
	{:else}
		{#if data.relaxedLabels.length > 0}
			<p class="relaxed-notice" role="status" data-testid="relaxed-search-notice">
				No exact matches for “{data.enteredQuery}”. Showing results without
				<strong>{data.relaxedLabels.join(' or ')}</strong>.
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
		{#if data.proximityLabel && !data.continuationPage && cards[0]?.outsideLocalRadius}
			<p class="results-summary" role="status">
				No matching therapists within {data.localRadiusKm} km. Showing therapists farther away.
			</p>
		{/if}
		<div class="grid">
			{#each cards as card, index (card.providerProfileId)}
				{#if card.outsideLocalRadius}
					{#if !cards[index - 1]?.outsideLocalRadius}
						<h2 class="section-label section-label--rest">Farther away</h2>
					{/if}
				{:else if data.proximityLabel || (isHomepageBrowse && availableCount > 0)}
					{#if index === 0 && availableCount > 0}
						<h2 class="section-label">
							{availableCount} available now{data.proximityLabel ? ' nearby' : ''}
						</h2>
					{:else if index === availableCount}
						<h2 class="section-label" class:section-label--rest={index > 0}>
							{index > 0 ? 'More therapists' : 'Therapists'}{data.proximityLabel ? ' nearby' : ''}
						</h2>
					{/if}
				{/if}
				<ProviderCard {card} />
			{/each}
		</div>
	{/if}
	{#if continuationQuery || continuation?.source === data || data.continuationPage}
		<nav class="pagination" aria-label="Search results pages">
			{#if loadMoreError}
				<p role="alert">{loadMoreError}</p>
			{/if}
			{#if data.continuationPage}
				<Button variant="ghost" href={hrefForState(pageSearchState)}>First results</Button>
			{/if}
			{#if continuationQuery}
				<Button
					variant="secondary"
					href={`/?${continuationQuery}`}
					disabled={loadingMore}
					onclick={loadMore}
				>
					{loadingMore ? 'Loading…' : 'Show more therapists'}
				</Button>
			{:else if continuation?.source === data}
				<p role="status" tabindex="-1" bind:this={paginationEnd}>All results shown</p>
			{/if}
		</nav>
	{/if}
</main>

<style>
	.page {
		max-width: 56rem;
		margin: 0 auto;
		padding: var(--space-lg) var(--space-md) 6rem;
		display: grid;
		gap: var(--space-lg);
	}
	.search-sticky {
		position: sticky;
		top: var(--sticky-offset);
		z-index: 10;
		display: grid;
		gap: var(--space-xs);
		padding: var(--space-xs) 0;
		background: var(--color-cream);
		box-shadow: 0 0 0 var(--space-sm) var(--color-cream);
	}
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
	.search-options {
		display: grid;
		gap: var(--space-xs);
	}
	.filters-desktop {
		display: block;
		min-width: 0;
	}
	.filters-mobile {
		display: none;
		min-width: 0;
	}
	@media (max-width: 767px) {
		.filters-desktop {
			display: none;
		}
		.filters-mobile {
			display: block;
		}
	}
	.filter-drawer {
		min-width: 0;
	}
	.filter-drawer__summary {
		min-height: 44px;
		display: flex;
		align-items: center;
		gap: var(--space-xs);
		cursor: pointer;
		color: var(--color-stone);
		list-style: none;
	}
	.filter-drawer__summary::-webkit-details-marker {
		display: none;
	}
	.filter-drawer__summary::after {
		content: '';
		width: 0.45em;
		height: 0.45em;
		border: solid currentColor;
		border-width: 0 1.5px 1.5px 0;
		transform: rotate(45deg);
	}
	.filter-drawer[open] > .filter-drawer__summary::after {
		transform: rotate(225deg);
	}
	.filter-drawer__summary:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
		border-radius: var(--radius-sm);
	}
	.applied-filters {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
		align-items: center;
	}
	.applied-chip {
		display: inline-flex;
		align-items: center;
		min-height: 36px;
		padding: 6px 12px;
		border-radius: var(--radius-pill);
		background: var(--color-ink);
		color: var(--color-paper);
		font-family: var(--font-label-family);
		font-size: 0.8125rem;
		font-weight: 600;
		text-decoration: none;
	}
	.applied-chip--clear {
		background: var(--color-paper);
		color: var(--color-ink);
		border: 1px solid var(--color-divider);
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
	.pagination {
		text-align: center;
	}
	@media (max-width: 767px) {
		.page {
			gap: var(--space-sm);
			padding-top: var(--space-sm);
		}
		.discover-intro .display {
			font-size: clamp(1.75rem, 7vw, 2.5rem);
			margin: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.search-sticky {
			box-shadow: none;
		}
	}
</style>
