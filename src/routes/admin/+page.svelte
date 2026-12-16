<script lang="ts">
	import { queueAgeSubLabel } from '$lib/admin/ops-kpi-format';

	let { data } = $props();
</script>

<main class="admin-panel admin-panel--top" data-testid="admin-ops-dashboard">
	<h1 class="headline">Ops dashboard</h1>
	<p class="body">
		Queue depth, sign-ups and live listings at a glance. Open a queue before it backs up.
	</p>

	<div class="kpi-row" aria-label="Platform operations summary">
		<a class="kpi-tile kpi-tile--link" href="/admin/identity" data-testid="kpi-identity-queue">
			<div class="kpi-label">Identity queue</div>
			<div class="kpi-value">{data.kpis.identityQueue.pendingCount}</div>
			<div class="kpi-sub">
				pending · {queueAgeSubLabel(data.kpis.identityQueue.avgAgeHours, 'no pending cases')}
			</div>
		</a>
		<a class="kpi-tile kpi-tile--link" href="/admin/reports" data-testid="kpi-reports-queue">
			<div class="kpi-label">Reports queue</div>
			<div class="kpi-value">{data.kpis.reportsQueue.openCount}</div>
			<div class="kpi-sub">
				open · {queueAgeSubLabel(data.kpis.reportsQueue.avgAgeHours, 'no open reports')}
			</div>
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
</style>
