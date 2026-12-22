<script lang="ts">
	import { goto } from '$app/navigation';
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import Button from '$lib/components/Button.svelte';
	import Card from '$lib/components/Card.svelte';
	import Disclosure from '$lib/components/Disclosure.svelte';
	import type {
		ChartAnnotationMarker,
		DashboardMetricView,
		ProviderDashboardView
	} from '$lib/server/modules/provider-analytics';
	import {
		chartAnnotationMarkerColor,
		chartAnnotationMarkerSymbol,
		demandTagOwnership,
		demandTagOwnershipLabel,
		hasEnoughTrendActivity,
		sparklineMarkerX,
		sparklineValueFromTrendLabel
	} from '$lib/provider-analytics-display';

	let {
		analytics,
		rangeDays,
		untaggedServiceTagIds = []
	}: {
		analytics: ProviderDashboardView;
		rangeDays: 7 | 30 | 90;
		/** Tags the provider's own services stand for but that are missing from the profile (B-03). */
		untaggedServiceTagIds?: string[];
	} = $props();

	const SPARKLINE_WIDTH = 90;
	const SPARKLINE_HEIGHT = 24;

	const ranges: Array<{ days: 7 | 30 | 90; label: string }> = [
		{ days: 7, label: '7 days' },
		{ days: 30, label: '30 days' },
		{ days: 90, label: '90 days' }
	];

	const metricTiles = $derived([
		{
			key: 'profile-views',
			label: 'Views',
			chartLabel: 'Profile views trend with your activity markers',
			metric: analytics.profileViews,
			stroke: 'var(--color-peach-deep)'
		},
		{
			key: 'search-appearances',
			label: 'Appearances',
			chartLabel: 'Search appearances trend with your activity markers',
			metric: analytics.searchAppearances,
			stroke: 'var(--color-pine)'
		},
		{
			key: 'contact-requests',
			label: 'Contacts',
			chartLabel: 'Contact requests trend with your activity markers',
			metric: analytics.contactRequests,
			stroke: 'var(--color-peach-deep)'
		}
	]);

	const demand = $derived(
		analytics.mostSearchedServices.map((service) => ({
			...service,
			ownership: demandTagOwnership(service.tagId, service.isMine, untaggedServiceTagIds)
		}))
	);
	const topService = $derived(demand[0] ?? null);
	const trendDates = $derived(analytics.profileViews.trend.map((point) => point.date));

	function rangeHref(days: 7 | 30 | 90): string {
		return days === 30 ? '/provider/dashboard' : `/provider/dashboard?range=${days}`;
	}

	async function selectRange(days: 7 | 30 | 90, event: MouseEvent) {
		if (days === rangeDays) {
			event.preventDefault();
			return;
		}
		event.preventDefault();
		const scrollY = window.scrollY;
		await goto(rangeHref(days), { refreshAll: true, replace: true });
		await tick();
		window.scrollTo(0, scrollY);
		document.getElementById('analytics-heading')?.focus();
	}

	function trendValues(metric: DashboardMetricView): number[] {
		return metric.trend.map((point) => sparklineValueFromTrendLabel(point.value));
	}

	function yFor(value: number, max: number): number {
		return SPARKLINE_HEIGHT - (value / max) * (SPARKLINE_HEIGHT - 4) - 2;
	}

	function sparklineD(metric: DashboardMetricView): string {
		const values = trendValues(metric);
		if (values.length === 0) {
			return `M0 ${SPARKLINE_HEIGHT / 2} L${SPARKLINE_WIDTH} ${SPARKLINE_HEIGHT / 2}`;
		}
		const max = Math.max(...values, 1);
		const step = values.length > 1 ? SPARKLINE_WIDTH / (values.length - 1) : SPARKLINE_WIDTH;
		return `M${values.map((value, index) => `${index * step} ${yFor(value, max)}`).join(' L')}`;
	}

	function markersForMetric(
		metric: DashboardMetricView
	): Array<ChartAnnotationMarker & { x: number; y: number }> {
		const values = trendValues(metric);
		const max = Math.max(...values, 1);
		return analytics.chartAnnotations.markers.flatMap((marker) => {
			const x = sparklineMarkerX(marker.date, trendDates, SPARKLINE_WIDTH);
			if (x == null) return [];
			const index = trendDates.indexOf(marker.date);
			return [{ ...marker, x, y: yFor(values[index] ?? 2, max) }];
		});
	}
</script>

{#snippet metricTile(tile: (typeof metricTiles)[number])}
	<Card>
		<p class="stat-label">{tile.label}</p>
		<p class="stat-value headline" data-testid={`analytics-${tile.key}`}>
			{tile.metric.currentTotal}
		</p>
		{#if tile.metric.priorPeriodComparison.direction !== 'insufficient'}<p
				class="comparison label"
				data-testid={`analytics-${tile.key}-comparison`}
			>
				{tile.metric.priorPeriodComparison.changeLabel}
			</p>{/if}
		{#if hasEnoughTrendActivity(tile.metric.trend)}
			<svg
				class="sparkline"
				width={SPARKLINE_WIDTH}
				height={SPARKLINE_HEIGHT}
				viewBox={`0 0 ${SPARKLINE_WIDTH} ${SPARKLINE_HEIGHT}`}
				fill="none"
				role="img"
				aria-label={tile.chartLabel}
				data-testid={`analytics-${tile.key}-chart`}
			>
				<path
					d={sparklineD(tile.metric)}
					stroke={tile.stroke}
					stroke-width="2"
					fill="none"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
				{#each markersForMetric(tile.metric) as marker (`${tile.key}-${marker.date}-${marker.type}`)}
					<g data-testid={`analytics-chart-marker-${marker.type}-${marker.date}`}>
						<title>{marker.label} on {marker.date}</title>
						<text
							x={marker.x}
							y={marker.y - 4}
							text-anchor="middle"
							font-size="8"
							fill={chartAnnotationMarkerColor(marker.type)}
						>
							{chartAnnotationMarkerSymbol(marker.type)}
						</text>
					</g>
				{/each}
			</svg>
		{:else if tile.metric.priorPeriodComparison.direction === 'insufficient'}
			<p class="chart-empty label">
				Trend appears after at least 7 days with enough activity to protect seeker privacy.
			</p>
		{/if}
	</Card>
{/snippet}

{#snippet addTagForm(tagId: string)}
	<form method="POST" action="?/linkServiceTag" use:enhance>
		<input type="hidden" name="tagId" value={tagId} />
		<Button variant="secondary" type="submit">Add tag</Button>
	</form>
{/snippet}

<section class="section" aria-labelledby="analytics-heading" data-testid="provider-analytics">
	<div class="section-header">
		<div>
			<h2 id="analytics-heading" class="title">Your reach</h2>
			<p class="body hint">See how seekers find and contact you.</p>
		</div>
		<div class="range-switch" role="group" aria-label="Analytics date range">
			{#each ranges as range (range.days)}
				<a
					class="range-btn"
					href={rangeHref(range.days)}
					aria-current={rangeDays === range.days ? 'true' : undefined}
					data-testid={`analytics-range-${range.days}`}
					onclick={(event) => void selectRange(range.days, event)}
				>
					{range.label}
				</a>
			{/each}
		</div>
	</div>

	<Disclosure summary="How these numbers are counted" framed testId="analytics-definitions">
		<ul class="definitions-list body">
			<li><strong>Views:</strong> {analytics.definitions.profileView}</li>
			<li><strong>Appearances:</strong> {analytics.definitions.searchAppearance}</li>
			<li><strong>Contacts:</strong> {analytics.definitions.contactRequest}</li>
			<li>Counts under 5 show as “&lt; 5” to protect seekers' privacy.</li>
		</ul>
	</Disclosure>

	{#if analytics.chartAnnotations.summaries.length > 0}
		<ul
			class="annotation-summaries"
			data-testid="analytics-chart-annotations"
			aria-label="Your activity on the chart"
		>
			{#each analytics.chartAnnotations.summaries as summary (summary.type)}
				<li
					class="annotation-summary"
					class:went-available={summary.type === 'went_available'}
					class:featured={summary.type === 'featured'}
					data-testid={`analytics-chart-summary-${summary.type}`}
				>
					<span class="annotation-symbol" aria-hidden="true">
						{chartAnnotationMarkerSymbol(summary.type)}
					</span>
					<span>{summary.label}</span>
				</li>
			{/each}
		</ul>
	{/if}

	<div class="stat-row">
		{#each metricTiles as tile (tile.key)}
			{@render metricTile(tile)}
		{/each}
		<Card>
			<p class="stat-label">Top search</p>
			{#if topService}
				<p
					class="stat-value text"
					data-testid="analytics-most-searched-service"
					class:mine={topService.ownership === 'mine'}
				>
					{topService.tag}
				</p>
				<p
					class="comparison label"
					class:mine={topService.ownership === 'mine'}
					data-testid="analytics-most-searched-ownership"
				>
					{topService.ownership === 'offered_untagged'
						? 'Offered, not tagged'
						: demandTagOwnershipLabel(topService.ownership)}
				</p>
			{:else}
				<p class="stat-value text" data-testid="analytics-most-searched-service">—</p>
			{/if}
		</Card>
	</div>

	{#if demand.length > 0}
		<div class="demand-signals" data-testid="analytics-demand-signals">
			<h3 class="demand-heading label">Demand signals you can act on</h3>
			<p class="body demand-copy">
				The services seekers search for most across Peach Finder, and whether you can be found for
				them.
			</p>
			<ul class="tag-list" aria-label="Top searched services">
				{#each demand as service (service.tagId)}
					<li
						class="tag-item"
						class:mine={service.ownership === 'mine'}
						data-testid={`analytics-demand-tag-${service.tagId}`}
					>
						<div class="tag-main">
							<span class="tag-name">{service.tag}</span>
							<span class="ownership label" data-testid="analytics-demand-ownership">
								{demandTagOwnershipLabel(service.ownership)}
							</span>
							{#if service.ownership === 'offered_untagged'}
								{@render addTagForm(service.tagId)}
							{:else if service.ownership === 'missing'}
								<a
									class="text-link"
									href={`/provider/onboarding?step=services&edit=1&tag=${encodeURIComponent(service.tagId)}`}
								>
									Add {service.tag} to a service →
								</a>
							{/if}
						</div>
						<span class="rank label">#{service.demandRank}</span>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</section>

<style>
	.chart-empty {
		margin: 0;
		color: var(--color-stone);
	}
	.section {
		display: grid;
		gap: var(--space-md);
	}
	.section-header {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-md);
		align-items: flex-start;
		justify-content: space-between;
	}
	.hint {
		margin: var(--space-xs) 0 0;
		color: var(--color-stone);
	}
	.range-switch {
		display: inline-flex;
		gap: 2px;
		padding: 3px;
		background: var(--color-blush);
		border-radius: var(--radius-pill);
	}
	.range-btn {
		min-height: 44px;
		padding: 6px 12px;
		border: 0;
		border-radius: var(--radius-pill);
		background: transparent;
		color: var(--color-stone);
		font-weight: 600;
		text-decoration: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}
	.range-btn[aria-current='true'] {
		background: var(--color-paper);
		color: var(--color-ink);
		box-shadow: var(--shadow-ambient-rest);
	}
	.range-btn:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.definitions-list {
		margin: 0;
		padding-left: 1.25rem;
		color: var(--color-stone);
		display: grid;
		gap: var(--space-xs);
	}
	.annotation-summaries {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-xs);
	}
	.annotation-summary {
		display: flex;
		align-items: center;
		gap: var(--space-xs);
		font-size: 0.875rem;
		font-weight: 600;
	}
	.annotation-summary.went-available {
		color: var(--color-peach-deep);
	}
	.annotation-summary.featured {
		color: var(--color-pine);
	}
	.annotation-symbol {
		font-size: 0.75rem;
		line-height: 1;
	}
	.stat-row {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-md);
	}
	.stat-label {
		margin: 0 0 var(--space-xs);
		color: var(--color-stone);
		hyphens: auto;
		overflow-wrap: normal;
	}
	.stat-value {
		margin: 0;
		color: var(--color-peach-deep);
		font-variant-numeric: tabular-nums;
	}
	.stat-value.text {
		font-family: var(--font-body-family);
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.35;
	}
	.stat-value.mine {
		color: var(--color-pine);
	}
	.comparison {
		margin: var(--space-xs) 0 var(--space-sm);
		color: var(--color-stone);
	}
	.comparison.mine {
		color: var(--color-pine);
	}

	.sparkline {
		display: block;
		max-width: 100%;
	}
	.demand-signals {
		border: 1px solid var(--color-divider);
		border-radius: var(--radius-lg);
		padding: var(--space-md);
		background: var(--color-paper);
		box-shadow: var(--shadow-ambient-rest);
	}
	.demand-heading {
		margin: 0;
		color: var(--color-ink);
	}
	.demand-copy {
		margin: var(--space-xs) 0 var(--space-sm);
		color: var(--color-stone);
	}
	.tag-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-xs);
	}
	.tag-item {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: var(--space-sm);
		padding: var(--space-sm) 0;
		border-bottom: 1px solid var(--color-divider);
		color: var(--color-stone);
	}
	.tag-item:last-child {
		border-bottom: 0;
		padding-bottom: 0;
	}
	.tag-main {
		display: grid;
		gap: 2px;
	}
	.tag-main {
		justify-items: start;
	}
	.tag-name {
		font-weight: 600;
		color: var(--color-ink);
	}
	.tag-item.mine .tag-name,
	.tag-item.mine .ownership {
		color: var(--color-pine);
	}
	.ownership {
		color: var(--color-stone);
	}
	.rank {
		color: var(--color-stone);
		flex-shrink: 0;
	}
	@media (prefers-reduced-motion: reduce) {
		.range-btn {
			transition: none;
		}
	}
</style>
