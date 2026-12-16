<script lang="ts">
	import { enhance } from '$app/forms';
	import { adminDocumentTitle } from '$lib/admin/admin-document-title';
	import { formatAdminDate, formatAdminDateTime } from '$lib/admin/admin-datetime';
	import { showAdminToast } from '$lib/admin/admin-toast';
	import Button from '$lib/components/Button.svelte';
	import Input from '$lib/components/Input.svelte';
	import StatusChip from '$lib/components/StatusChip.svelte';

	let { data, form } = $props();

	let exportingUserId = $state<string | null>(null);
	let showAllReports = $state<Record<string, boolean>>({});

	function contactLine(item: (typeof data.results)[number]): string {
		const parts: string[] = [];
		if (item.email) parts.push(item.email);
		if (item.phone) parts.push(item.phone);
		return parts.join(' · ');
	}

	function badgeSummary(item: (typeof data.results)[number]): string {
		const parts: string[] = [];
		if (item.identityVerified) parts.push('Identity verified');
		if (item.activeThisWeek) parts.push('Active this week');
		if (parts.length === 0) return 'No badges';
		return parts.join(' · ');
	}

	function statusLabel(status: string): string {
		if (status === 'open') return 'Open';
		if (status === 'acted') return 'Acted on';
		if (status === 'dismissed') return 'Dismissed';
		return status;
	}

	function visibleReports(item: (typeof data.results)[number]) {
		if (showAllReports[item.userId]) return item.reportHistory;
		return item.reportHistory.slice(0, 10);
	}

	function downloadExport(json: string, name: string) {
		const blob = new Blob([json], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = `peach-finder-export-${name.replace(/\s+/g, '-').toLowerCase()}.json`;
		link.click();
		URL.revokeObjectURL(url);
	}

	async function copyId(value: string) {
		try {
			await navigator.clipboard.writeText(value);
			showAdminToast('Copied.');
		} catch {
			showAdminToast('Could not copy that ID.');
		}
	}
</script>

<svelte:head>
	<title>{adminDocumentTitle('Account lookup')}</title>
</svelte:head>

<main class="admin-panel admin-panel--top" data-testid="admin-account-lookup">
	<h1 class="headline">Account lookup</h1>
	<p class="body intro">
		Search by name, email or phone to see a person's badges, billing and reports. This view is
		read-only — there is no way to sign in as someone else.
	</p>

	<form class="admin-search" method="GET" action="/admin/accounts" role="search">
		<Input
			id="admin-account-search"
			name="q"
			label="Search accounts"
			type="search"
			placeholder="Name, email, or phone"
			value={data.query}
			autocomplete="off"
		/>
		<div class="search-actions">
			<Button type="submit" variant="secondary">Search</Button>
		</div>
	</form>

	{#if data.query.length > 0 && data.query.length < 2}
		<p class="body admin-empty">Enter at least two characters to search.</p>
	{:else if data.query.length >= 2 && data.results.length === 0}
		<p class="body admin-empty" data-testid="account-lookup-empty">
			No accounts match that search.
		</p>
	{:else if data.results.length > 0}
		{#if form?.exportError}
			<p class="body" role="alert">{form.exportError}</p>
		{/if}
		<div class="queue-list" data-testid="account-lookup-results">
			{#each data.results as item (item.userId)}
				<article class="queue-row" data-testid="account-lookup-item" data-user-id={item.userId}>
					<div class="queue-row__top">
						<div>
							<div class="queue-row__who">{item.displayName}</div>
							{#if item.email || item.phone}
								<div class="queue-row__contact">{contactLine(item)}</div>
							{/if}
							<div class="queue-row__meta">
								{item.roleLabel} · {item.verificationLabel} · joined {item.joinedLabel}
							</div>
						</div>
						<div class="chips">
							{#if item.listingLabel}
								<span data-testid="listing-state-chip">
									<StatusChip tone="ok">{item.listingLabel}</StatusChip>
								</span>
							{:else if item.providerProfileId}
								<StatusChip>No listing</StatusChip>
							{/if}
							{#if item.openReportsCount > 0}
								<StatusChip tone="warn">
									{item.openReportsCount} open report{item.openReportsCount === 1 ? '' : 's'}
								</StatusChip>
							{/if}
						</div>
					</div>

					<div class="queue-row__body" data-testid="account-summary-line">
						{badgeSummary(item)} · {item.openReportsCount} open report{item.openReportsCount === 1
							? ''
							: 's'} · last moderation action: {item.lastModerationLabel}
					</div>

					<dl class="ids">
						<div>
							<dt>User ID</dt>
							<dd>
								<code>{item.userId}</code>
								<button type="button" class="text-button" onclick={() => copyId(item.userId)}>
									Copy
								</button>
							</dd>
						</div>
						{#if item.providerProfileId}
							<div>
								<dt>Profile ID</dt>
								<dd>
									<code>{item.providerProfileId}</code>
									<button
										type="button"
										class="text-button"
										onclick={() => copyId(item.providerProfileId ?? '')}
									>
										Copy
									</button>
								</dd>
							</div>
						{/if}
					</dl>

					<div class="queue-row__actions">
						<details class="detail-disclosure" data-testid="account-report-history">
							<summary class="detail-disclosure__summary">Reports</summary>
							<div class="detail-panel">
								<h2 class="detail-panel__title">Report history</h2>
								{#if item.reportHistory.length === 0}
									<p class="body">No reports filed or received.</p>
								{:else}
									<table class="history-table">
										<caption class="visually-hidden">
											Reports filed or received by {item.displayName}
										</caption>
										<thead>
											<tr>
												<th scope="col">Date</th>
												<th scope="col">Filed / received</th>
												<th scope="col">Reason</th>
												<th scope="col">Status</th>
											</tr>
										</thead>
										<tbody>
											{#each visibleReports(item) as report (report.reportId)}
												<tr>
													<td>
														<time datetime={report.createdAt} title={report.ageLabel}>
															{formatAdminDate(report.createdAt)}
														</time>
													</td>
													<td>{report.role === 'filed' ? 'Filed' : 'Received'}</td>
													<td>{report.reasonLabel}</td>
													<td>
														{#if report.status === 'open'}
															<a href={`/admin/reports?act=${report.reportId}`}>
																{statusLabel(report.status)}
															</a>
														{:else}
															<a
																href={`/admin/audit?targetType=report&targetId=${report.reportId}`}
															>
																{statusLabel(report.status)}
															</a>
														{/if}
													</td>
												</tr>
											{/each}
										</tbody>
									</table>
									{#if item.reportHistory.length > 10 && !showAllReports[item.userId]}
										<button
											type="button"
											class="text-button"
											onclick={() => (showAllReports = { ...showAllReports, [item.userId]: true })}
										>
											Show all {item.reportHistory.length}
										</button>
									{/if}
								{/if}
							</div>
						</details>

						<details class="detail-disclosure" data-testid="account-moderation-history">
							<summary class="detail-disclosure__summary">Moderation history</summary>
							<div class="detail-panel">
								<h2 class="detail-panel__title">Moderation history</h2>
								{#if item.moderationHistory.length === 0}
									<p class="body">No moderation actions.</p>
								{:else}
									<ul class="history-list">
										{#each item.moderationHistory as action (action.moderationActionId)}
											<li>
												{formatAdminDateTime(action.createdAt)} · {action.actionLabel} · {action.reason}
											</li>
										{/each}
									</ul>
								{/if}
							</div>
						</details>

						{#if item.providerProfileId && item.billing}
							<details class="detail-disclosure" data-testid="account-billing-state">
								<summary class="detail-disclosure__summary">Billing</summary>
								<div class="detail-panel">
									<h2 class="detail-panel__title">Billing / listing state</h2>
									<dl class="billing-facts">
										<dt>Listing state</dt>
										<dd title={item.billing.state}>{item.billing.listingLabel}</dd>
										{#if item.billing.trialEndsAt}
											<dt>Trial ends</dt>
											<dd>{formatAdminDate(item.billing.trialEndsAt)}</dd>
										{/if}
										<dt>Last updated</dt>
										<dd>{formatAdminDateTime(item.billing.updatedAt)}</dd>
									</dl>
								</div>
							</details>
						{/if}
					</div>

					<div class="toolbar">
						<Button
							variant="secondary"
							href={item.providerProfileId
								? `/admin/moderation?action=unpublish&targetId=${item.providerProfileId}`
								: `/admin/moderation?action=suspend&targetId=${item.userId}`}
						>
							Moderate…
						</Button>
						<form
							method="POST"
							action="?/exportUser"
							data-testid="account-export-form"
							use:enhance={({ formData }) => {
								formData.set('exportNonce', crypto.randomUUID());
								exportingUserId = item.userId;
								const name = item.displayName;
								return async ({ result, update }) => {
									await update();
									exportingUserId = null;
									if (result.type === 'success') {
										showAdminToast(`Export for ${name} is ready.`);
									}
								};
							}}
						>
							<input type="hidden" name="userId" value={item.userId} />
							<input type="hidden" name="exportNonce" value="" />
							<Button
								type="submit"
								variant="secondary"
								loading={exportingUserId === item.userId}
								testId="account-export-user"
							>
								Export
							</Button>
						</form>
						{#if form?.exportedUserId === item.userId && form.exportMessage}
							<p class="body" data-testid="account-export-complete">{form.exportMessage}</p>
							{#if form.exportJson}
								<button
									type="button"
									class="text-button"
									onclick={() => downloadExport(form.exportJson ?? '', item.displayName)}
								>
									Download JSON
								</button>
							{/if}
						{/if}
						<details class="detail-disclosure">
							<summary class="detail-disclosure__summary">Audit trail</summary>
							<div class="detail-panel">
								<a
									class="audit-link"
									href="/admin/audit?targetType=user&targetId={item.userId}"
									data-testid="account-audit-trail"
								>
									Account audit trail
								</a>
								{#if item.providerProfileId}
									<a
										class="audit-link"
										href="/admin/audit?targetType=provider_profile&targetId={item.providerProfileId}"
										data-testid="profile-audit-trail"
									>
										Profile audit trail
									</a>
								{/if}
							</div>
						</details>
					</div>
				</article>
			{/each}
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

	.admin-search {
		margin-top: var(--space-md);
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
		max-width: 28rem;
	}

	.search-actions {
		display: flex;
		gap: var(--space-sm);
	}

	.admin-empty {
		margin-top: var(--space-md);
	}

	.queue-list {
		margin-top: var(--space-lg);
		display: flex;
		flex-direction: column;
		gap: var(--space-md);
	}

	.queue-row {
		background: var(--color-paper);
		border-radius: var(--radius-md);
		padding: var(--space-md);
		box-shadow: var(--shadow-ambient-rest);
	}

	.queue-row__top {
		display: flex;
		justify-content: space-between;
		gap: var(--space-md);
		align-items: flex-start;
	}

	.queue-row__who {
		font-weight: 700;
	}

	.queue-row__contact {
		margin-top: 2px;
		font-weight: 400;
		color: var(--color-stone);
	}

	.queue-row__meta {
		margin-top: var(--space-xs);
		font-size: 0.875rem;
		color: var(--color-stone);
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-xs);
		justify-content: flex-end;
	}

	.queue-row__body {
		margin-top: var(--space-sm);
		font-size: 0.9375rem;
		color: var(--color-stone);
	}

	.ids {
		margin: var(--space-sm) 0 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.ids div {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: baseline;
	}

	.ids dt {
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--color-stone);
	}

	.ids dd {
		margin: 0;
		display: flex;
		gap: 8px;
		align-items: center;
	}

	code {
		font-size: 0.75rem;
		word-break: break-all;
	}

	.queue-row__actions,
	.toolbar {
		margin-top: var(--space-md);
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
		align-items: center;
	}

	.detail-disclosure {
		border-radius: var(--radius-pill);
	}

	.detail-disclosure__summary {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		padding: 8px 16px;
		border-radius: var(--radius-pill);
		border: 1px solid var(--color-stone);
		background: var(--color-paper);
		color: var(--color-pine);
		font-family: var(--font-title-family);
		font-size: 0.875rem;
		font-weight: var(--font-title-weight);
		cursor: pointer;
		list-style: none;
		width: fit-content;
	}

	.detail-disclosure__summary::-webkit-details-marker {
		display: none;
	}

	.detail-disclosure__summary:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}

	.detail-panel {
		margin-top: var(--space-md);
		padding-top: var(--space-md);
		flex-basis: 100%;
	}

	.detail-panel__title {
		font-size: 0.9375rem;
		font-weight: 700;
		margin: 0 0 var(--space-sm);
	}

	.history-list {
		margin: 0;
		padding-left: 1.25rem;
		color: var(--color-stone);
		font-size: 0.875rem;
	}

	.history-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.875rem;
	}

	.history-table th,
	.history-table td {
		text-align: left;
		padding: 6px 8px;
		border-bottom: 1px solid var(--color-divider);
		vertical-align: top;
	}

	.billing-facts {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--space-xs) var(--space-md);
		font-size: 0.875rem;
		margin: 0;
	}

	.billing-facts dt {
		font-weight: 700;
		color: var(--color-stone);
	}

	.billing-facts dd {
		margin: 0;
		color: var(--color-ink);
	}

	.text-button {
		border: 0;
		background: none;
		color: var(--color-pine);
		font-weight: 600;
		cursor: pointer;
		padding: 0;
		min-height: 44px;
	}

	.text-button:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}

	.audit-link {
		display: inline-flex;
		margin-right: var(--space-md);
		color: var(--color-pine);
		font-weight: 600;
	}
</style>
