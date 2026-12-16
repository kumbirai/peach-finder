<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import { onMount, tick } from 'svelte';
	import {
		DEVICE_AREA_HINTS,
		hasGrantedLocationPermission,
		requestCurrentAreaSlug
	} from '$lib/discovery/device-area';
	import { recordJourneyEvent } from '$lib/journey-metrics';
	import SearchBar from './SearchBar.svelte';

	type AreaEntry = 'manual' | keyof typeof DEVICE_AREA_HINTS;

	const areaHints: Record<AreaEntry, string> = {
		manual: 'Choose an area to see therapists nearby.',
		...DEVICE_AREA_HINTS
	};

	let {
		proximityLabel,
		orphanProximity,
		clearProximityHref,
		useLocationByDefault,
		onAreaChange
	}: {
		proximityLabel: string | null;
		orphanProximity: boolean;
		clearProximityHref: string;
		useLocationByDefault: boolean;
		onAreaChange: (areaSlug: string, automatic: boolean) => Promise<void>;
	} = $props();

	let ready = $state(false);
	let requesting = $state(false);
	let areaEntry = $state<AreaEntry | null>(null);
	let control = $state<HTMLDivElement>();
	let clearLocationLink = $state<HTMLAnchorElement>();
	let locationRequest: AbortController | undefined;

	const announcement = $derived(
		proximityLabel ? `Searching ${proximityLabel.replace(/^Near /, 'near ')}.` : ''
	);

	beforeNavigate(() => {
		locationRequest?.abort();
		areaEntry = null;
	});

	onMount(() => {
		ready = true;
		if (useLocationByDefault) void locate(true);
		return () => locationRequest?.abort();
	});

	async function locate(automatic: boolean) {
		locationRequest?.abort();
		const request = new AbortController();
		locationRequest = request;
		if (!automatic) requesting = true;

		try {
			if (automatic && !(await hasGrantedLocationPermission())) return;
			if (request.signal.aborted) return;

			const result = await requestCurrentAreaSlug(request.signal);
			if (request.signal.aborted) return;
			if (!result.ok) {
				if (!automatic) {
					recordJourneyEvent({
						event: 'location_resolution',
						outcome: result.reason === 'denied' ? 'denied' : 'unavailable'
					});
					await openAreaEntry(result.reason);
				}
				return;
			}

			await onAreaChange(result.areaSlug, automatic);
			recordJourneyEvent({ event: 'location_resolution', outcome: 'device' });
			if (!automatic) {
				await tick();
				clearLocationLink?.focus();
			}
		} finally {
			if (locationRequest === request) locationRequest = undefined;
			if (!automatic) requesting = false;
		}
	}

	async function openAreaEntry(entry: AreaEntry = 'manual') {
		locationRequest?.abort();
		areaEntry = entry;
		await tick();
		control?.querySelector<HTMLInputElement>('#manual-area-input')?.focus();
	}

	async function cancelManualEntry() {
		const selector = areaEntry === 'manual' ? '.area-button' : '.device-button';
		areaEntry = null;
		await tick();
		control?.querySelector<HTMLButtonElement>(selector)?.focus();
	}

	async function selectArea(areaSlug: string) {
		const previousEntry = areaEntry;
		await onAreaChange(areaSlug, false);
		if (!proximityLabel) {
			areaEntry = previousEntry;
			return;
		}
		areaEntry = null;
		recordJourneyEvent({ event: 'location_resolution', outcome: 'manual' });
		await tick();
		clearLocationLink?.focus();
	}
</script>

{#snippet locationIcon()}
	<svg
		class="location-icon"
		width="14"
		height="14"
		viewBox="0 0 24 24"
		fill="none"
		aria-hidden="true"
	>
		<path
			d="M12 21s-7-6.1-7-11a7 7 0 1 1 14 0c0 4.9-7 11-7 11z"
			stroke="currentColor"
			stroke-width="2"
		/>
		<circle cx="12" cy="10" r="2.5" stroke="currentColor" stroke-width="2" />
	</svg>
{/snippet}

<div class="near-me" data-testid="near-me-control" bind:this={control}>
	<span class="visually-hidden" role="status">{announcement}</span>
	{#if areaEntry}
		<div class="manual-area" data-testid="manual-area-entry">
			<p class="manual-area__hint" id="manual-area-hint">{areaHints[areaEntry]}</p>
			<SearchBar
				id="manual-area-input"
				label="Your area"
				descriptionId="manual-area-hint"
				placeholder="e.g. Rosebank"
				submitLabel="Set area"
				compact
				areaOnly
				onSearch={selectArea}
			/>
			<button
				type="button"
				class="near-me-button area-button cancel-button"
				aria-label="Cancel choosing an area"
				onclick={cancelManualEntry}
			>
				Cancel
			</button>
		</div>
	{:else if proximityLabel}
		<div class="location-row" data-testid="proximity-active">
			{@render locationIcon()}
			<span data-testid="proximity-status">{proximityLabel}</span>
			<button
				type="button"
				class="near-me-button area-button"
				disabled={!ready}
				onclick={() => void openAreaEntry()}
			>
				Change area
			</button>
			<a
				class="clear-link"
				data-testid="proximity-clear"
				href={clearProximityHref}
				bind:this={clearLocationLink}
			>
				Clear
			</a>
		</div>
	{:else}
		<div class="location-row">
			<button
				type="button"
				class="near-me-button device-button"
				data-testid="near-me-button"
				disabled={!ready || requesting}
				onclick={() => void locate(false)}
			>
				{@render locationIcon()}
				{requesting ? 'Locating…' : 'Near me'}
			</button>
			<button
				type="button"
				class="near-me-button area-button"
				disabled={!ready}
				onclick={() => void openAreaEntry()}
			>
				Choose area
			</button>
			{#if orphanProximity}
				<a class="clear-link" data-testid="orphan-proximity-clear" href={clearProximityHref}>
					Clear
				</a>
			{/if}
		</div>
	{/if}
</div>

<style>
	.near-me {
		display: grid;
		gap: var(--space-sm);
	}
	.location-row {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		flex-wrap: wrap;
		color: var(--color-stone);
		font-size: 0.8125rem;
		font-weight: 600;
		letter-spacing: 0.02em;
	}
	.location-icon {
		flex-shrink: 0;
		color: var(--color-pine);
	}
	.near-me-button {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		border: none;
		background: transparent;
		color: var(--color-stone);
		font: inherit;
		font-weight: 600;
		letter-spacing: 0.02em;
		padding: 0;
		min-height: 44px;
		cursor: pointer;
	}
	.near-me-button:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
		border-radius: var(--radius-sm);
	}
	.near-me-button:disabled {
		opacity: 0.6;
		cursor: wait;
	}
	.area-button {
		color: var(--color-peach-deep);
	}
	.cancel-button {
		justify-self: start;
		min-height: 44px;
	}
	.clear-link {
		margin-left: auto;
		border: none;
		background: transparent;
		color: var(--color-peach-deep);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
		min-height: 44px;
		padding: 0 var(--space-sm);
		text-decoration: none;
		display: inline-flex;
		align-items: center;
	}
	.clear-link:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.manual-area {
		display: grid;
		gap: var(--space-sm);
	}
	.manual-area__hint {
		margin: 0;
		color: var(--color-stone);
		font-size: 0.875rem;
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
</style>
