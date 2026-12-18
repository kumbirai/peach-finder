<script lang="ts">
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { tick } from 'svelte';
	import AreaLandingFaq from '$lib/components/AreaLandingFaq.svelte';
	import DiscoverResults from '$lib/components/DiscoverResults.svelte';
	import JsonLd from '$lib/components/JsonLd.svelte';
	import NearMeControl from '$lib/components/NearMeControl.svelte';
	import SearchBar from '$lib/components/SearchBar.svelte';
	import SearchFilters from '$lib/components/SearchFilters.svelte';
	import {
		DISCOVERY_MANUAL_FILTER_CHIPS,
		isManualFilterActive,
		manualFilterIntentKey,
		toggleManualFilter,
		visibleDerivedIntents
	} from '$lib/manual-filters';
	import {
		buildDiscoveryContinuation,
		fetchDiscoverySearchPage,
		mergeUniqueSearchCards
	} from '$lib/discovery/paginate-search';
	import {
		continuationForFingerprint,
		type DiscoveryContinuation
	} from '$lib/discovery/continuation-history';
	import { areaLandingSearchHref } from '$lib/seo/area-search-url';
	import {
		clearProximitySearchHref,
		hasResultFilters,
		removeIntentFromState,
		structuredQueryToParams,
		type SearchUrlState
	} from '$lib/search-url';
	import { stateFingerprint } from '$lib/recent-searches';
	import type { AppliedIntent, RelaxationSuggestion, SearchCard } from '$lib/types/discovery';

	let {
		data
	}: {
		data: {
			seo: { origin: string };
			area: { slug: string; name: string };
			canonical: string;
			robotsNoindex: boolean;
			metaTitle: string;
			metaDescription: string;
			intro: string;
			faqs: { question: string; answer: string }[];
			structuredData: Record<string, unknown>[];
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
			proximityLabel: string | null;
			localRadiusKm: number;
			pageLimit: number | null;
			relaxation: RelaxationSuggestion | null;
		};
	} = $props();

	let searching = $state(false);
	let loadingMore = $state(false);
	let loadMoreError = $state('');
	let paginationEnd = $state<HTMLParagraphElement>();
	let restoredFor = $state<string | null>(null);
	let pageRequest: AbortController | undefined;
	let continuation = $state.raw<{
		source: typeof data;
		cards: SearchCard[];
		cursor: string | null;
	} | null>(null);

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
		near: true,
		nearDisabled: false,
		lat: null,
		lng: null,
		areaSlug: data.area.slug,
		enteredQuery: data.enteredQuery
	}));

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

	const visibleAppliedIntents = $derived(
		data.appliedIntents.filter((intent) => intent.key !== 'near' && !intent.key.startsWith('area:'))
	);
	const derivedSummaryIntents = $derived(
		visibleDerivedIntents(visibleAppliedIntents, pageSearchState)
	);
	const activeManualChips = $derived(
		DISCOVERY_MANUAL_FILTER_CHIPS.filter((chip) => isManualFilterActive(chip, pageSearchState))
	);
	const summaryChipCount = $derived(
		derivedSummaryIntents.length + activeManualChips.length + (data.available ? 1 : 0)
	);

	const resultsSummary = $derived.by(() => {
		const noun = data.totalCount === 1 ? 'therapist' : 'therapists';
		const shown = Math.min(cards.length, data.totalCount);
		const label = data.proximityLabel;
		const scope = label ? ` ${label.charAt(0).toLowerCase()}${label.slice(1)}` : '';
		return `Showing ${shown} of ${data.totalCount} ${noun} in ${data.area.name}${scope}`;
	});

	function hrefForState(state: SearchUrlState): string {
		return areaLandingSearchHref(data.area.slug, state);
	}

	const manualFilterHrefs = $derived.by(() =>
		Object.fromEntries(
			DISCOVERY_MANUAL_FILTER_CHIPS.map((chip) => [
				manualFilterIntentKey(chip),
				hrefForState(toggleManualFilter(chip, pageSearchState))
			])
		)
	);
	const availableToggleHref = $derived(
		hrefForState({
			...pageSearchState,
			available: !pageSearchState.available,
			enteredQuery: pageSearchState.available ? null : (pageSearchState.enteredQuery ?? null)
		})
	);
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
	const clearProximityHref = $derived(clearProximitySearchHref(pageSearchState));

	async function submitSearch(q: string) {
		searching = true;
		const trimmed = q.trim();
		try {
			await goto(
				areaLandingSearchHref(data.area.slug, {
					...pageSearchState,
					q: trimmed,
					enteredQuery: null
				})
			);
		} finally {
			searching = false;
		}
	}

	async function applyArea(areaSlug: string) {
		await goto(
			areaLandingSearchHref(areaSlug, {
				...pageSearchState,
				near: true,
				areaSlug
			})
		);
	}

	async function loadMore(event: MouseEvent) {
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
			return;
		}
		event.preventDefault();
		if (!continuationQuery || loadingMore) return;
		const trigger = event.currentTarget;
		const source = data;
		const previousExtra = continuation?.source === source ? continuation.cards : [];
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
				previousExtra,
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

	function paginationHref(queryString: string): string {
		const params = new URLSearchParams(queryString);
		return areaLandingSearchHref(data.area.slug, pageSearchState, {
			cursor: params.get('cursor'),
			limit: data.pageLimit
		});
	}

	const isFilteredBrowse = $derived(Boolean(data.q.trim()) || hasResultFilters(pageSearchState));
</script>

<svelte:head>
	<title>{data.metaTitle}</title>
	<meta name="description" content={data.metaDescription} />
	<link rel="canonical" href={data.canonical} />
	{#if data.robotsNoindex}
		<meta name="robots" content="noindex, follow" />
	{/if}
	<meta property="og:title" content={data.metaTitle} />
	<meta property="og:description" content={data.metaDescription} />
	<meta property="og:url" content={data.canonical} />
	<meta property="og:type" content="website" />
	<meta name="twitter:card" content="summary" />
	<meta name="twitter:title" content={data.metaTitle} />
	<meta name="twitter:description" content={data.metaDescription} />
</svelte:head>

<JsonLd schema={data.structuredData} />

<main class="page">
	<nav class="breadcrumb label" aria-label="Breadcrumb">
		<a href="/">Home</a>
		<span aria-hidden="true"> / </span>
		<span>Massage therapists</span>
		<span aria-hidden="true"> / </span>
		<span aria-current="page">{data.area.name}</span>
	</nav>

	<section class="intro">
		<h1 class="display">Massage therapists in {data.area.name}</h1>
		<p class="lede">{data.intro}</p>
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
				<a class="applied-chip" href={intentHrefs[intent.key] ?? hrefForState(pageSearchState)}>
					{intent.label}
					<span class="sr-only">, remove filter</span>
				</a>
			{/each}
			{#each activeManualChips as chip (manualFilterIntentKey(chip))}
				<a
					class="applied-chip"
					href={manualFilterHrefs[manualFilterIntentKey(chip)] ?? hrefForState(pageSearchState)}
				>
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
			proximityLabel={data.proximityLabel ?? data.area.name}
			orphanProximity={false}
			clearProximityHref={clearProximityHref}
			useLocationByDefault={false}
			onAreaChange={applyArea}
		/>
		<div class="filters-desktop" data-testid="desktop-filter-panel">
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
		</div>
		<details class="filter-drawer filters-mobile" data-testid="mobile-filter-drawer">
			<summary class="filter-drawer__summary label">Filters</summary>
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
		</details>
	</div>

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
		clearEverythingHref={hrefForState({
			...pageSearchState,
			q: '',
			enteredQuery: null,
			verified: false,
			available: false,
			langs: [],
			tags: [],
			minRating: null,
			minReviews: null,
			priceMin: null,
			priceMax: null
		})}
		{relaxationHref}
		{visibleAppliedIntents}
		{resultsSummary}
		isHomepageBrowse={!isFilteredBrowse}
		{searching}
		{loadingMore}
		{loadMoreError}
		{continuationQuery}
		{paginationHref}
		firstResultsHref={hrefForState(pageSearchState)}
		onLoadMore={loadMore}
		allResultsShown={false}
		bind:paginationEnd
	/>

	<AreaLandingFaq areaName={data.area.name} faqs={data.faqs} />
</main>

<style>
	.page {
		max-width: 56rem;
		margin: 0 auto;
		padding: var(--space-lg) var(--space-md) 6rem;
		display: grid;
		gap: var(--space-lg);
	}
	.breadcrumb {
		margin: 0;
		color: var(--color-stone);
	}
	.breadcrumb a {
		color: var(--color-pine);
	}
	.intro {
		display: grid;
		gap: var(--space-sm);
	}
	.lede {
		margin: 0;
		color: var(--color-ink);
		line-height: 1.5;
		max-width: 40rem;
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
	.applied-filters {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-xs);
	}
	.applied-chip {
		font-family: var(--font-label-family);
		font-size: var(--font-label-size);
		padding: var(--space-xs) var(--space-sm);
		border-radius: var(--radius-pill);
		background: var(--color-blush);
		color: var(--color-ink);
		text-decoration: none;
	}
	.applied-chip--clear {
		background: transparent;
		border: 1px solid var(--color-divider);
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
	.filter-drawer__summary {
		cursor: pointer;
	}
</style>