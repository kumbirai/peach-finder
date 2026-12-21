<script lang="ts">
	import { adminDocumentTitle } from '$lib/admin/admin-document-title';
	import { formatAdminDateTime } from '$lib/admin/admin-datetime';
	import { queueAgeSubLabel } from '$lib/admin/ops-kpi-format';
	import OverdueChip from '$lib/components/OverdueChip.svelte';

	let { data } = $props();
</script>

<svelte:head>
	<title>{adminDocumentTitle('Overview')}</title>
</svelte:head>

<main class="admin-panel admin-panel--top" data-testid="admin-ops-dashboard">
	<h1 class="headline">Ops dashboard</h1>
	<p class="body">
		Queue depth, sign-ups and live listings at a glance. Open a queue before it backs up.
	</p>
	<p class="updated">Updated {formatAdminDateTime(data.updatedAt)}</p>
	<p><a class="text-link" href="/admin/search">Review unmatched searches →</a></p>

	<div class="kpi-row" aria-label="Platform operations summary">
		<a class="kpi-tile kpi-tile--link" href="/admin/identity" data-testid="kpi-identity-queue">
			<div class="kpi-label">Identity queue</div>
			<div class="kpi-value">{data.kpis.identityQueue.pendingCount}</div>
			<div class="kpi-sub">
				pending · {queueAgeSubLabel(data.kpis.identityQueue.avgAgeHours, 'no pending cases')}
				{#if data.kpis.identityQueue.overdueCount > 0}
					· Overdue: {data.kpis.identityQueue.overdueCount} older than 48 hours
				{/if}
			</div>
			<span class="view-queue">View queue →</span>
		</a>
		<a class="kpi-tile kpi-tile--link" href="/admin/reports" data-testid="kpi-reports-queue">
			<div class="kpi-label">Reports queue</div>
			<div class="kpi-value">{data.kpis.reportsQueue.openCount}</div>
			<div class="kpi-sub">
				open · {queueAgeSubLabel(data.kpis.reportsQueue.avgAgeHours, 'no open reports')}
				{#if data.kpis.reportsQueue.overdueCount > 0}
					· Overdue: {data.kpis.reportsQueue.overdueCount} older than 48 hours
				{/if}
			</div>
			<span class="view-queue">View queue →</span>
		</a>
		<div class="kpi-tile" data-testid="kpi-registrations">
			<div class="kpi-label">New registrations</div>
			<div class="kpi-value">{data.kpis.registrations.count}</div>
			<div class="kpi-sub">{data.kpis.registrationRangeLabel}</div>
		</div>
		<div class="kpi-tile" data-testid="kpi-active-listings">
			<div class="kpi-label">Active listings</div>
			<div class="kpi-value">{data.kpis.activeListings}</div>
			<div class="kpi-sub">live now</div>
		</div>
	</div>

	<section class="attention" aria-labelledby="needs-attention">
		<h2 id="needs-attention">Needs attention</h2>
		<div class="attention-grid">
			<div>
				<h3>Oldest identity cases</h3>
				{#if data.identityAttention.length === 0}
					<p class="body">No pending identity cases.</p>
				{:else}
					<ul>
						{#each data.identityAttention as item (item.caseId)}
							<li>
								<a href="/admin/identity">{item.displayName}</a>
								<span>
									{#if item.overdue}<OverdueChip />{/if}
									{item.queueAgeLabel}
								</span>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
			<div>
				<h3>Highest-severity reports</h3>
				{#if data.reportAttention.length === 0}
					<p class="body">No open reports.</p>
				{:else}
					<ul>
						{#each data.reportAttention as item (item.reportId)}
							<li>
								<a href={`/admin/reports?act=${item.reportId}`}>
									{item.label} · {item.openCount} open
								</a>
								<span>
									{#if item.overdue}<OverdueChip />{/if}
									{item.queueAgeLabel}
								</span>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</div>
	</section>
</main>

<style>
	.admin-panel {
		padding: 0 var(--space-lg) var(--space-xl);
	}

	.admin-panel--top {
		padding-top: var(--space-lg);
	}

	.headline {
		font-family: var(--font-display-family);
		font-size: var(--font-headline-size);
	}

	.body {
		margin-top: var(--space-sm);
		color: var(--color-stone);
		max-width: 42rem;
	}

	.kpi-row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
		gap: var(--space-md);
		margin: var(--space-lg) 0;
	}

	@media (min-width: 768px) {
		.kpi-row {
			grid-template-columns: repeat(4, 1fr);
		}
	}

	.kpi-tile {
		background: var(--color-paper);
		border-radius: var(--radius-md);
		padding: var(--space-md);
		box-shadow: var(--shadow-ambient-rest);
	}

	.kpi-label {
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--color-stone);
		letter-spacing: 0.02em;
	}

	.kpi-value {
		font-family: var(--font-display-family);
		font-size: 1.625rem;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
		margin-top: 2px;
	}

	.kpi-sub {
		font-size: 0.75rem;
		color: var(--color-stone);
		margin-top: 2px;
	}

	.kpi-tile--link {
		display: block;
		color: inherit;
		text-decoration: none;
		transition: box-shadow var(--motion-duration-fast) var(--motion-ease-out-expo);
	}
	.kpi-tile--link:hover {
		box-shadow: var(--shadow-lift-hover);
	}
	.kpi-tile--link:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}

	.view-queue {
		display: inline-block;
		margin-top: var(--space-sm);
		font-size: 0.8125rem;
		font-weight: 700;
		color: var(--color-pine);
	}

	.updated {
		margin-top: var(--space-xs);
		color: var(--color-stone);
		font-size: 0.8125rem;
	}

	.attention {
		margin-top: var(--space-lg);
	}

	.attention h2,
	.attention h3 {
		font-family: var(--font-display-family);
		font-weight: 500;
	}

	.attention-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
		gap: var(--space-md);
	}

	.attention ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.attention li {
		display: flex;
		justify-content: space-between;
		gap: var(--space-sm);
		padding: 8px 0;
		border-bottom: 1px solid var(--color-divider);
	}

	.attention a {
		color: var(--color-ink);
		font-weight: 600;
	}
</style>
