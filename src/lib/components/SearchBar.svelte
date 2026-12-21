<script lang="ts">
	import BrandIcon from '$lib/components/BrandIcon.svelte';
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import Skeleton from '$lib/components/Skeleton.svelte';
	import { suggestKindLabel } from '$lib/suggest-kind-label';
	import type { Suggestion } from '$lib/types/discovery';

	const SUGGEST_DEBOUNCE_MS = 50;

	function isAbortError(error: unknown): boolean {
		return error instanceof DOMException && error.name === 'AbortError';
	}

	let {
		id = 'search',
		name = 'q',
		value = '',
		placeholder = 'e.g. Deep tissue',
		label = 'Search therapists',
		descriptionId,
		disabled = false,
		areaOnly = false,
		compact = false,
		compactVisibleHint = null,
		submitLabel = 'Search',
		filters = [],
		onSearch
	}: {
		id?: string;
		name?: string;
		value?: string;
		placeholder?: string;
		label?: string;
		descriptionId?: string;
		disabled?: boolean;
		areaOnly?: boolean;
		compact?: boolean;
		/** Short label shown above the field on narrow viewports (PF-03). */
		compactVisibleHint?: string | null;
		submitLabel?: string;
		filters?: [name: string, value: string][];
		onSearch?: (query: string) => void | Promise<void>;
	} = $props();

	let query = $state(untrack(() => value));
	let suggestions = $state<Suggestion[]>([]);
	let loading = $state(false);
	let suggestionStatus = $state('');
	let open = $state(false);
	let activeIndex = $state(-1);
	const listboxId = $derived(`${id}-suggestions`);
	let debounceTimer: ReturnType<typeof setTimeout> | undefined;
	let abortController: AbortController | undefined;
	let fetchGeneration = 0;

	function closeList() {
		clearTimeout(debounceTimer);
		fetchGeneration += 1;
		abortController?.abort();
		open = false;
		loading = false;
		activeIndex = -1;
	}

	$effect(() => () => {
		clearTimeout(debounceTimer);
		abortController?.abort();
	});

	async function fetchSuggestions(q: string, generation: number) {
		const request = new AbortController();
		abortController = request;
		try {
			const params = new URLSearchParams(areaOnly ? { q, kind: 'area' } : { q });
			const res = await fetch(`/api/discovery/suggest?${params}`, { signal: request.signal });
			if (generation !== fetchGeneration) return;
			if (!res.ok) throw new Error('Suggestions request failed');
			const body = (await res.json()) as { data?: Suggestion[] };
			if (generation !== fetchGeneration || request.signal.aborted) return;
			const rows = Array.isArray(body.data) ? body.data : [];
			suggestions = rows;
			activeIndex = rows.length && !areaOnly ? 0 : -1;
			open = rows.length > 0;
			if (areaOnly) {
				suggestionStatus = rows.length
					? `${rows.length} ${rows.length === 1 ? 'area' : 'areas'} found.`
					: 'No areas found.';
			}
		} catch (error) {
			if (generation !== fetchGeneration || request.signal.aborted || isAbortError(error)) {
				return;
			}
			open = false;
			if (areaOnly) suggestionStatus = 'Could not look up areas. Try again.';
		} finally {
			if (generation === fetchGeneration && !request.signal.aborted) loading = false;
		}
	}

	function scheduleFetch(next: string) {
		clearTimeout(debounceTimer);
		fetchGeneration += 1;
		abortController?.abort();
		suggestions = [];
		suggestionStatus = '';
		open = false;
		activeIndex = -1;
		const trimmed = next.trim();
		if (!trimmed) {
			loading = false;
			return;
		}
		loading = true;
		const generation = fetchGeneration;
		debounceTimer = setTimeout(
			() => void fetchSuggestions(trimmed, generation),
			SUGGEST_DEBOUNCE_MS
		);
	}

	async function ensureAreaSuggestions(): Promise<void> {
		const trimmed = query.trim();
		if (!trimmed) return;
		if (suggestions.length > 0 && !loading) return;
		clearTimeout(debounceTimer);
		fetchGeneration += 1;
		abortController?.abort();
		const generation = fetchGeneration;
		loading = true;
		suggestionStatus = '';
		await fetchSuggestions(trimmed, generation);
	}

	function onInput(event: Event) {
		const next = (event.currentTarget as HTMLInputElement).value;
		query = next;
		scheduleFetch(next);
	}

	async function navigateToQuery(next: string) {
		const trimmed = next.trim();
		closeList();
		if (onSearch) {
			await onSearch(trimmed);
			return;
		}
		if (!trimmed) {
			await goto('/');
			return;
		}
		await goto(`/?q=${encodeURIComponent(trimmed)}`);
	}

	async function selectSuggestion(suggestion: Suggestion) {
		query = suggestion.label ?? suggestion.term;
		await navigateToQuery(suggestion.term);
	}

	async function onSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (areaOnly) {
			const trimmed = query.trim();
			if (!trimmed) {
				suggestionStatus = 'Enter your area.';
				return;
			}
			await ensureAreaSuggestions();
			const match = suggestions[activeIndex] ?? suggestions[0];
			if (match) await selectSuggestion(match);
			else if (!suggestionStatus) suggestionStatus = 'No areas found.';
			return;
		}
		await navigateToQuery(query);
	}

	function onKeydown(event: KeyboardEvent) {
		if (!open || suggestions.length === 0) {
			if (event.key === 'Escape' && (open || loading)) {
				event.preventDefault();
				closeList();
			} else if (
				areaOnly &&
				suggestions.length > 0 &&
				(event.key === 'ArrowDown' || event.key === 'ArrowUp')
			) {
				event.preventDefault();
				open = true;
				activeIndex = event.key === 'ArrowDown' ? 0 : suggestions.length - 1;
			}
			return;
		}

		switch (event.key) {
			case 'ArrowDown':
				event.preventDefault();
				activeIndex = (activeIndex + 1) % suggestions.length;
				break;
			case 'ArrowUp':
				event.preventDefault();
				activeIndex = activeIndex <= 0 ? suggestions.length - 1 : activeIndex - 1;
				break;
			case 'Enter':
				if (activeIndex >= 0) {
					const selected = suggestions[activeIndex];
					if (selected) {
						event.preventDefault();
						void selectSuggestion(selected);
					}
				}
				break;
			case 'Escape':
				event.preventDefault();
				closeList();
				break;
		}
	}

	function onBlur(event: FocusEvent) {
		const next = event.relatedTarget as Node | null;
		const root = (event.currentTarget as HTMLElement).closest('.search-bar-root');
		if (next && root?.contains(next)) return;
		closeList();
	}
</script>

<div
	class="search-bar-root"
	class:search-bar-root--compact={compact}
	class:search-bar-root--area={areaOnly}
>
	{#if compact && compactVisibleHint}
		<p class="compact-hint label" id="{id}-compact-hint">{compactVisibleHint}</p>
	{/if}
	<form class="search-form" class:compact action={areaOnly ? undefined : '/'} onsubmit={onSubmit}>
		{#each filters as [key, filterValue], index (index)}
			<input type="hidden" name={key} value={filterValue} />
		{/each}
		<div class="search-bar" class:search-bar--open={open}>
			<BrandIcon name="search" size={20} class="search-icon" />
			<label class="visually-hidden" for={id}>{label}</label>
			<input
				{id}
				{name}
				class="search-input"
				type="search"
				{placeholder}
				{disabled}
				autocomplete="off"
				role="combobox"
				aria-autocomplete="list"
				aria-describedby={[
					descriptionId,
					compact && compactVisibleHint ? `${id}-compact-hint` : null
				]
					.filter(Boolean)
					.join(' ') || undefined}
				aria-expanded={open}
				aria-controls={open ? listboxId : undefined}
				aria-activedescendant={activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined}
				bind:value={query}
				oninput={onInput}
				onkeydown={onKeydown}
				onblur={onBlur}
			/>
			{#if compact}
				<button class="submit-button" type="submit" {disabled} aria-label={submitLabel}>
					<span class="submit-label">{submitLabel}</span>
					{#if !areaOnly}<span class="submit-icon" aria-hidden="true">
							<BrandIcon name="search" size={20} />
						</span>{/if}
				</button>
			{/if}
		</div>
		{#if !compact}<button class="submit-button" type="submit" {disabled}>{submitLabel}</button>{/if}
	</form>

	{#if areaOnly}
		<p class="suggestion-status" class:visually-hidden={!suggestionStatus || open} role="status">
			{suggestionStatus}
		</p>
	{/if}

	{#if open || loading}
		<div class="suggestions-panel" data-testid="search-suggestions-panel">
			{#if loading && suggestions.length === 0}
				<div class="suggestions-skeleton" aria-hidden="true">
					<Skeleton lines={3} />
				</div>
			{:else}
				<ul
					id={listboxId}
					class="suggestions-list"
					role="listbox"
					aria-label={areaOnly ? 'Area suggestions' : 'Search suggestions'}
				>
					{#each suggestions as suggestion, index (suggestion.term + suggestion.kind)}
						<li role="presentation">
							<button
								type="button"
								id={`${id}-option-${index}`}
								class="suggestion"
								class:suggestion--active={index === activeIndex}
								role="option"
								tabindex="-1"
								aria-selected={index === activeIndex}
								data-testid="search-suggestion"
								data-suggestion-kind={suggestion.kind}
								onmousedown={(event) => event.preventDefault()}
								onclick={() => void selectSuggestion(suggestion)}
							>
								<span class="suggestion-term">{suggestion.label ?? suggestion.term}</span>
								<span class="suggestion-kind">{suggestKindLabel(suggestion.kind)}</span>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}
</div>

<style>
	.search-bar-root {
		position: relative;
	}
	.search-form {
		display: grid;
		gap: var(--space-md);
	}
	.compact-hint {
		display: none;
		margin: 0 0 var(--space-xs);
		color: var(--color-stone);
	}
	.compact {
		grid-template-columns: minmax(0, 1fr);
	}
	.compact .search-bar {
		min-height: 54px;
		padding-right: 4px;
	}
	.compact .submit-button {
		flex: none;
		min-height: 46px;
		padding-inline: 1.25rem;
		white-space: nowrap;
	}
	.submit-icon {
		display: none;
	}
	@media (max-width: 767px) {
		.search-bar-root--compact .compact-hint {
			display: block;
		}
		.search-bar-root--compact:not(.search-bar-root--area) .search-bar > :global(.search-icon) {
			display: none;
		}
		.search-bar-root--compact:not(.search-bar-root--area) .submit-label {
			display: none;
		}
		.search-bar-root--compact:not(.search-bar-root--area) .submit-icon {
			display: inline-flex;
		}
		.search-bar-root--compact:not(.search-bar-root--area) .submit-button {
			width: 46px;
			padding: 0;
		}
	}
	.suggestion-status {
		margin: var(--space-xs) 0 0;
		color: var(--color-stone);
	}
	.search-bar {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		background: var(--color-paper);
		border: 1px solid var(--color-stone);
		border-radius: var(--radius-pill);
		padding: 4px var(--space-md);
		min-height: 48px;
		color: var(--color-stone);
	}
	.search-bar:has(.search-input:focus-visible) {
		outline: 2px solid var(--color-ink);
		outline-offset: 2px;
	}
	.search-bar--open {
		border-bottom-left-radius: var(--radius-md);
		border-bottom-right-radius: var(--radius-md);
	}
	:global(.search-icon) {
		flex-shrink: 0;
	}
	.search-input {
		border: none;
		outline: none;
		background: transparent;
		font-family: var(--font-body-family);
		font-size: var(--font-body-size);
		color: var(--color-ink);
		width: 100%;
		min-width: 0;
		min-height: 44px;
	}
	.search-input::placeholder {
		color: var(--color-stone);
	}
	.search-input:focus {
		outline: none;
	}
	.submit-button {
		justify-self: start;
		background: var(--color-peach-deep);
		color: var(--color-paper);
		border: none;
		border-radius: var(--radius-pill);
		padding: 0.75rem 1.5rem;
		min-height: 44px;
		font-family: var(--font-body-family);
		font-weight: 600;
		cursor: pointer;
		box-shadow: var(--shadow-ambient-rest);
	}
	.submit-button:focus-visible {
		outline: 2px solid var(--color-ink);
		outline-offset: 2px;
	}
	.submit-button:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.suggestions-panel {
		position: absolute;
		top: calc(100% + var(--space-xs));
		left: 0;
		right: 0;
		z-index: 20;
		background: var(--color-paper);
		border: 1px solid var(--color-stone);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-lift-hover);
		overflow: hidden;
	}
	.suggestions-skeleton {
		padding: var(--space-md);
	}
	.suggestions-list {
		list-style: none;
		margin: 0;
		padding: var(--space-xs);
		display: grid;
		gap: 2px;
	}
	.suggestion {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-md);
		width: 100%;
		min-height: 44px;
		padding: var(--space-sm) var(--space-md);
		border: none;
		border-radius: var(--radius-md);
		background: transparent;
		color: var(--color-ink);
		font-family: var(--font-body-family);
		font-size: var(--font-body-size);
		text-align: left;
		cursor: pointer;
	}
	.suggestion:hover,
	.suggestion--active {
		background: var(--color-blush);
	}
	.suggestion:focus-visible {
		outline: none;
		box-shadow: 0 0 0 3px var(--color-focus-ring);
	}
	.suggestion-term {
		font-weight: 500;
		text-transform: capitalize;
	}
	.suggestion-kind {
		font-family: var(--font-label-family);
		font-size: var(--font-label-size);
		font-weight: var(--font-label-weight);
		letter-spacing: var(--font-label-letter-spacing);
		color: var(--color-stone);
		text-transform: none;
	}
	.visually-hidden {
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
	@media (prefers-reduced-motion: reduce) {
		.search-bar:focus-within {
			box-shadow: none;
			border-width: 2px;
		}
	}
</style>
