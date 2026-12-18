<script lang="ts">
	import BrandIcon from '$lib/components/BrandIcon.svelte';
	import BrandMark from '$lib/components/BrandMark.svelte';
	import { browser } from '$app/env';
	import { onMount, tick } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import DiscoverResults from '$lib/components/DiscoverResults.svelte';
	import NearMeControl from '$lib/components/NearMeControl.svelte';
	import RecentSearches from '$lib/components/RecentSearches.svelte';
	import SearchBar from '$lib/components/SearchBar.svelte';
	import SearchFilters from '$lib/components/SearchFilters.svelte';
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
		buildDiscoveryContinuation,
		fetchDiscoverySearchPage,
		mergeUniqueSearchCards
	} from '$lib/discovery/paginate-search';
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
			seo: { origin: string };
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
			const result = await fetchDiscoverySearchPage(continuationQuery, request.signal);
			if (data !== source || request.signal.aborted) return;
			const { added } = mergeUniqueSearchCards(cards, result.data);
			const transferFocus = document.activeElement === trigger;
			const snapshot = buildDiscoveryContinuation({
				fingerprint: stateFingerprint(pageSearchState),
				previousExtra: previousCards,
				added,
				nextCursor: result.meta.nextCursor
			});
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
	<link rel="canonical" href={data.seo.origin + '/'} />
</svelte:head>

<main class="page">
	<section class="discover-intro" class:discover-intro--browse={isHomepageBrowse}>
		<h1 class="display">Find a massage therapist, right now.</h1>
		{#if isHomepageBrowse}
			<p class="intro-copy">
				Explore nearby therapists, see who’s available and message them directly.
			</p>
			<div class="intro-mark"><BrandMark variant="symbol" width={156} /></div>
		{/if}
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
			<summary class="filter-drawer__summary label">
				<BrandIcon name="filters" size={18} /> Filters
			</summary>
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

	<DiscoverResults
		{cards}
		totalCount={data.totalCount}
		continuationPage={data.continuationPage}
		relaxedLabels={data.relaxedLabels}
		alternatives={data.alternatives}
		enteredQuery={data.enteredQuery}
		q={data.q}
		available={data.available}
		appliedIntents={data.appliedIntents}
		relaxation={data.relaxation}
		proximityLabel={data.proximityLabel}
		localRadiusKm={data.localRadiusKm}
		clearQueryHref={hrefForState({ ...pageSearchState, q: '' })}
		clearEverythingHref="/"
		{relaxationHref}
		{visibleAppliedIntents}
		{resultsSummary}
		{isHomepageBrowse}
		{searching}
		{loadingMore}
		{loadMoreError}
		{continuationQuery}
		paginationHref={(qs) => `/?${qs}`}
		firstResultsHref={hrefForState(pageSearchState)}
		onLoadMore={loadMore}
		allResultsShown={continuation?.source === data && !continuationQuery}
		bind:paginationEnd
	/>
</main>

<style>
	.page {
		max-width: 56rem;
		margin: 0 auto;
		padding: var(--space-lg) var(--space-md) 6rem;
		display: grid;
		gap: var(--space-lg);
	}
	.discover-intro--browse {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		padding: clamp(var(--space-lg), 4vw, var(--space-xl));
		background: var(--color-blush);
		border-radius: var(--radius-lg);
	}
	.discover-intro--browse h1 {
		max-width: 16ch;
		text-wrap: wrap;
	}
	.intro-copy {
		max-width: 43ch;
		margin: var(--space-sm) 0 0;
		color: var(--color-stone);
	}
	.intro-mark {
		position: absolute;
		z-index: -1;
		right: var(--space-xl);
		bottom: calc(-1 * var(--space-sm));
		opacity: 0.14;
		transform: rotate(-12deg);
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
	@media (max-width: 767px) {
		.page {
			gap: var(--space-sm);
			padding-top: var(--space-sm);
		}
		.discover-intro--browse {
			padding: var(--space-md);
		}
		.intro-mark {
			display: none;
		}
		.intro-copy {
			font-size: 0.9375rem;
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
