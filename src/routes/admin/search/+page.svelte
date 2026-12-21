<script lang="ts">
	import { adminDocumentTitle } from '$lib/admin/admin-document-title';
	import { formatAdminDateTime } from '$lib/admin/admin-datetime';

	let {
		data
	}: { data: { queries: Array<{ query: string; searches: number; lastSeenAt: string }> } } =
		$props();
</script>

<svelte:head>
	<title>{adminDocumentTitle('Unmatched searches')}</title>
</svelte:head>

<main class="admin-panel">
	<h1 class="headline">Unmatched searches</h1>
	<p class="body">
		Search terms with no exact results in the last 30 days. Use these to improve the search lexicon.
	</p>
	{#if data.queries.length === 0}
		<p class="body">No unmatched searches recorded yet.</p>
	{:else}
		<div class="table-wrap">
			<table>
				<caption class="sr-only">Most common unmatched search terms</caption>
				<thead>
					<tr>
						<th scope="col">Search term</th><th scope="col">Searches</th><th scope="col">
							Last seen
						</th>
					</tr>
				</thead>
				<tbody>
					{#each data.queries as row (row.query)}
						<tr>
							<td>{row.query}</td><td>{row.searches}</td><td>
								<time datetime={row.lastSeenAt}>{formatAdminDateTime(row.lastSeenAt)}</time>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
	<a class="text-link" href="/admin/config">Edit search vocabulary →</a>
</main>

<style>
	.admin-panel {
		padding: var(--space-lg);
	}
	.body {
		color: var(--color-stone);
	}
	.table-wrap {
		overflow-x: auto;
		margin-block: var(--space-lg);
	}
	table {
		width: 100%;
		border-collapse: collapse;
		text-align: left;
	}
	th,
	td {
		padding: var(--space-sm);
		border-bottom: 1px solid var(--color-divider);
	}
	th {
		font-family: var(--font-label-family);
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
</style>
