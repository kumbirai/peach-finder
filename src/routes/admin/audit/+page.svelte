<script lang="ts">
	import { AUDIT_ACTION_OPTIONS, auditActionLabel } from '$lib/admin/audit-action-label';
	import { adminDocumentTitle } from '$lib/admin/admin-document-title';
	import { formatAdminDateTime } from '$lib/admin/admin-datetime';
	import AdminSelect from '$lib/components/AdminSelect.svelte';
	import Button from '$lib/components/Button.svelte';
	import Input from '$lib/components/Input.svelte';
	import { SvelteURLSearchParams } from 'svelte/reactivity';

	let { data } = $props();

	type AuditEntry = (typeof data.entries)[number];

	let entries = $state<AuditEntry[]>([]);
	let nextCursor = $state<string | null>(null);
	let loadingMore = $state(false);
	let loadError = $state<string | null>(null);

	$effect(() => {
		entries = [...data.entries];
		nextCursor = data.nextCursor;
		loadError = null;
		loadingMore = false;
	});

	function filterQuery(): Record<string, string> {
		const filters = data.filters;
		const query: Record<string, string> = {};
		if (filters.targetType) query.targetType = filters.targetType;
		if (filters.targetId && !filters.invalidTargetId) query.targetId = filters.targetId;
		if (filters.actorId && !filters.invalidActorId) query.actorId = filters.actorId;
		if (filters.action) query.action = filters.action;
		if (filters.from && !filters.invalidFrom) query.from = filters.from;
		if (filters.to && !filters.invalidTo) query.to = filters.to;
		return query;
	}

	const exportHref = $derived.by(() => {
		const query = new SvelteURLSearchParams(filterQuery()).toString();
		return query ? `/admin/api/audit/export?${query}` : '/admin/api/audit/export';
	});

	function targetOptions() {
		return [{ value: '', label: 'Any target' }, ...data.targetTypeOptions];
	}

	function actionOptions() {
		return [{ value: '', label: 'Any action' }, ...AUDIT_ACTION_OPTIONS];
	}

	async function loadOlder(): Promise<void> {
		if (!nextCursor || loadingMore) return;
		loadingMore = true;
		loadError = null;
		try {
			const params = new SvelteURLSearchParams(filterQuery());
			params.set('cursor', nextCursor);
			if (data.filters.limit) params.set('limit', String(data.filters.limit));
			const path = data.mode === 'target' ? '/admin/api/audit' : '/admin/api/audit/recent';
			const response = await fetch(`${path}?${params.toString()}`);
			if (!response.ok) {
				loadError = 'Could not load older entries. Try again.';
				return;
			}
			const body = (await response.json()) as {
				data: AuditEntry[];
				meta?: { nextCursor?: string | null };
			};
			entries = [...entries, ...body.data];
			nextCursor = body.meta?.nextCursor ?? null;
		} catch {
			loadError = 'Could not load older entries. Try again.';
		} finally {
			loadingMore = false;
		}
	}
</script>

<svelte:head>
	<title>{adminDocumentTitle('Audit log')}</title>
</svelte:head>

<main class="admin-panel admin-panel--top" data-testid="admin-audit-log">
	<h1 class="headline">Audit log</h1>
	<p class="body intro">This log can't be edited.</p>

	<form class="audit-filters" method="GET" action="/admin/audit" role="search">
		<AdminSelect
			id="audit-target-type"
			name="targetType"
			label="Target type"
			value={data.filters.targetType}
			options={targetOptions()}
		/>
		<Input
			id="audit-target-id"
			name="targetId"
			label="Target ID"
			value={data.filters.targetId}
			error={data.filters.invalidTargetId ? 'Enter a valid target ID (UUID).' : ''}
		/>
		<Input
			id="audit-actor-id"
			name="actorId"
			label="Actor ID"
			value={data.filters.actorId}
			error={data.filters.invalidActorId ? 'Enter a valid actor ID (UUID).' : ''}
		/>
		<AdminSelect
			id="audit-action"
			name="action"
			label="Action"
			value={data.filters.action}
			options={actionOptions()}
		/>
		<Input
			id="audit-from"
			name="from"
			type="date"
			label="From"
			value={data.filters.from}
			error={data.filters.invalidFrom ? 'Enter a valid start date.' : ''}
		/>
		<Input
			id="audit-to"
			name="to"
			type="date"
			label="To"
			value={data.filters.to}
			error={data.filters.invalidTo ? 'Enter a valid end date.' : ''}
		/>
		<div class="filter-actions">
			<Button type="submit" variant="secondary">Apply</Button>
			<a class="export-link" href={exportHref}>Download CSV</a>
		</div>
	</form>

	{#if loadError}
		<p class="form-message" role="alert">{loadError}</p>
	{/if}

	{#if entries.length === 0}
		<p class="body admin-empty">No audit entries match this view.</p>
	{:else}
		<div class="table-wrap">
			<table>
				<caption class="visually-hidden">Audit entries</caption>
				<thead>
					<tr>
						<th scope="col">Time</th>
						<th scope="col">Actor</th>
						<th scope="col">Action</th>
						<th scope="col">Target</th>
						<th scope="col">Reason</th>
					</tr>
				</thead>
				<tbody>
					{#each entries as entry (entry.id)}
						<tr data-testid="audit-log-entry" data-audit-id={entry.id}>
							<td>
								<time datetime={entry.occurredAt} title={entry.occurredAt}>
									{formatAdminDateTime(entry.occurredAt)}
								</time>
							</td>
							<td data-testid="audit-actor">{entry.actorDisplayName}</td>
							<td>
								{auditActionLabel(entry.action)}
								<span class="visually-hidden">{entry.action}</span>
							</td>
							<td title={entry.targetId}>{entry.targetType}</td>
							<td data-testid="audit-reason">{entry.reason ?? '—'}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}

	{#if nextCursor}
		<div class="load-more">
			<Button
				type="button"
				variant="secondary"
				testId="audit-log-load-more"
				loading={loadingMore}
				onclick={() => void loadOlder()}
			>
				Load older entries
			</Button>
		</div>
	{/if}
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
	}

	.intro {
		max-width: 40rem;
	}

	.audit-filters {
		margin-top: var(--space-md);
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
		gap: var(--space-sm);
		align-items: end;
	}

	.filter-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
		align-items: center;
	}

	.export-link {
		color: var(--color-pine);
		font-weight: 600;
	}

	.admin-empty {
		margin-top: var(--space-md);
	}

	.table-wrap {
		margin-top: var(--space-lg);
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.875rem;
	}

	th,
	td {
		text-align: left;
		padding: 8px 10px;
		border-bottom: 1px solid var(--color-divider);
		vertical-align: top;
	}

	th {
		font-size: 0.75rem;
		color: var(--color-stone);
		font-weight: 700;
	}

	td {
		color: var(--color-ink);
	}

	time {
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}

	.form-message {
		color: var(--color-error);
		margin: var(--space-sm) 0;
	}

	.load-more {
		margin-top: var(--space-md);
	}
</style>
