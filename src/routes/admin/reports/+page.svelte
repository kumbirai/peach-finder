<script lang="ts">
	import { enhance } from '$app/forms';
	import { onMount, tick } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import AdminSelect from '$lib/components/AdminSelect.svelte';
	import AdminReasonField from '$lib/components/AdminReasonField.svelte';
	import PublicProfileView from '$lib/components/PublicProfileView.svelte';
	import { actionResultMessage, bannerFormMessage, fieldError } from '$lib/admin/action-result';
	import { openDetailsInitially } from '$lib/admin/open-details-initially';
	import { adminDocumentTitle } from '$lib/admin/admin-document-title';
	import { formatAdminDateTime } from '$lib/admin/admin-datetime';
	import { focusFirstInvalid } from '$lib/admin/focus-invalid';
	import {
		moderationActionTitle,
		moderationConsequence,
		reportActionOptionLabel,
		siblingOpenReportsLabel,
		type ModerationActionKind
	} from '$lib/admin/moderation-copy';
	import { REPORT_REASON_PRESETS } from '$lib/admin/reason-presets';
	import { visibleThreadMessages } from '$lib/admin/thread-evidence';
	import { showAdminToast } from '$lib/admin/admin-toast';
	import type { PublicProfile } from '$lib/types/profile';
	import {
		reportsQueuePageHref,
		reportsQueueClearHref,
		reportsQueueWithoutActHref
	} from './queue-href';

	let { data, form } = $props();

	type ThreadMessage = {
		senderDisplayName: string;
		body: string;
		sentAt: string;
		isReporter: boolean;
	};
	type Evidence = {
		targetType: string;
		freeText: string | null;
		reviewRemoved?: boolean;
		threadMessages?: ThreadMessage[];
		profile?: PublicProfile;
		review?: {
			rating: number;
			body: string | null;
			replyBody: string | null;
			providerDisplayName: string;
		};
		photo?: { ownerDisplayName: string };
	};

	let evidence = $state<Record<string, Evidence>>({});
	let evidenceError = $state<Record<string, string>>({});
	let expandedThreads = $state<Record<string, boolean>>({});
	let chosenAction = $state<Record<string, string>>({});
	let acting = $state(false);
	let narrow = $state(false);
	let filtersOpen = $state(true);

	onMount(() => {
		const media = window.matchMedia('(max-width: 719px)');
		const apply = () => {
			narrow = media.matches;
			if (media.matches) filtersOpen = false;
		};
		apply();
		media.addEventListener('change', apply);
		return () => media.removeEventListener('change', apply);
	});
	let dismissing = $state(false);
	let selectedReportIds = $state<string[]>([]);
	let bulkConfirming = $state(false);
	let bulkNote = $state('');

	const title = $derived(adminDocumentTitle('Reports queue', data.stats.openCount));
	const queueBanner = $derived(bannerFormMessage(form, ['note', 'reason', 'action']));
	const filterCount = $derived(
		(data.filter.reason ? 1 : 0) +
			(data.filter.search ? 1 : 0) +
			(data.filter.sort !== 'oldest' ? 1 : 0)
	);

	async function loadEvidence(reportId: string) {
		if (evidence[reportId] || evidenceError[reportId] === 'loading') return;
		evidenceError = { ...evidenceError, [reportId]: 'loading' };
		try {
			const response = await fetch(`/admin/api/trust/reports/${reportId}`);
			if (!response.ok) {
				evidenceError = { ...evidenceError, [reportId]: 'Could not load this evidence.' };
				return;
			}
			const body = (await response.json()) as { data: Evidence };
			evidence = { ...evidence, [reportId]: body.data };
			const nextErrors = { ...evidenceError };
			delete nextErrors[reportId];
			evidenceError = nextErrors;
		} catch {
			evidenceError = { ...evidenceError, [reportId]: 'Could not load this evidence.' };
		}
	}

	function onToggle(event: Event, reportId: string) {
		const details = event.currentTarget;
		if (details instanceof HTMLDetailsElement && details.open) void loadEvidence(reportId);
	}

	$effect(() => {
		const actId = data.actReportId;
		if (!actId) return;
		const match = data.cases.find(
			(item) =>
				item.primaryReportId === actId || item.members.some((member) => member.reportId === actId)
		);
		if (match) void loadEvidence(match.primaryReportId);
	});

	function actionFor(reportId: string, fallback: string): ModerationActionKind {
		return (chosenAction[reportId] ?? fallback) as ModerationActionKind;
	}

	async function afterAction(
		update: (opts?: { reset?: boolean }) => Promise<void>,
		resultType: string,
		message: string | undefined,
		auditHref: string
	) {
		await update({ reset: false });
		acting = false;
		dismissing = false;
		await tick();
		focusFirstInvalid();
		if (resultType === 'success' && message) {
			showAdminToast(message, { href: auditHref, label: 'View audit' });
		}
	}
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>

<main class="admin-panel admin-panel--top" data-testid="admin-reports-queue">
	<h1 class="headline">Reports queue</h1>
	<p class="statline">
		{data.totalReports} of {data.stats.openCount} open reports · {data.cases.filter(
			(item) => item.overdue
		).length} overdue on this page
		{#if data.filter.reason || data.filter.search}
			· <a href={reportsQueueClearHref(data.filter.sort)}>Clear filter</a>
		{/if}
	</p>

	{#if narrow}
		<button
			type="button"
			class="filter-toggle"
			aria-expanded={filtersOpen}
			onclick={() => (filtersOpen = !filtersOpen)}
		>
			Filter{filterCount ? ` (${filterCount})` : ''}
		</button>
	{/if}
	<form
		class="toolbar"
		class:toolbar--hidden={narrow && !filtersOpen}
		method="GET"
		action="/admin/reports"
	>
		<AdminSelect
			id="report-reason"
			name="reason"
			label="Reason"
			value={data.filter.reason ?? ''}
			options={[{ value: '', label: 'All reasons' }, ...data.reasonOptions]}
			onchange={(event) => (event.currentTarget as HTMLSelectElement).form?.requestSubmit()}
		/>
		<AdminSelect
			id="report-sort"
			name="sort"
			label="Order"
			value={data.filter.sort}
			options={[
				{ value: 'oldest', label: 'Oldest first' },
				{ value: 'newest', label: 'Newest first' },
				{ value: 'severity', label: 'Highest severity' }
			]}
			onchange={(event) => (event.currentTarget as HTMLSelectElement).form?.requestSubmit()}
		/>
		<label>
			Search
			<input
				type="search"
				name="q"
				value={data.filter.search}
				placeholder="Name or report ID"
				onchange={(event) => event.currentTarget.form?.requestSubmit()}
			/>
		</label>
		<noscript><button type="submit">Apply</button></noscript>
	</form>

	{#if queueBanner}
		<p class="form-message" role="alert">{queueBanner}</p>
	{/if}
	{#if data.cases.length > 0}
		<form id="bulk-dismiss" method="POST" action="?/bulkDismiss" class="bulk-dismiss">
			<label for="bulk-dismiss-note">Dismissal reason for selected cases</label>
			<input id="bulk-dismiss-note" name="note" bind:value={bulkNote} maxlength="2000" required />
			{#if bulkConfirming}
				<p role="status">
					Dismiss all open reports in {selectedReportIds.length} selected case{selectedReportIds.length ===
					1
						? ''
						: 's'}?
				</p>
				<Button
					type="submit"
					variant="danger"
					disabled={selectedReportIds.length === 0 || !bulkNote.trim()}
				>
					Confirm dismissal
				</Button>
				<Button type="button" variant="ghost" onclick={() => (bulkConfirming = false)}>
					Cancel
				</Button>
			{:else}
				<Button
					type="button"
					variant="secondary"
					disabled={selectedReportIds.length === 0 || !bulkNote.trim()}
					onclick={() => (bulkConfirming = true)}
				>
					Review dismissal
				</Button>
			{/if}
		</form>
	{/if}

	<div class="queue-list">
		{#if data.cases.length === 0}
			<p class="empty">No open reports match this view.</p>
		{/if}
		{#each data.cases as reportCase (reportCase.primaryReportId)}
			{@const loaded = evidence[reportCase.primaryReportId]}
			{@const allowed = data.actionsByTarget[reportCase.targetType] ?? []}
			<article
				class="queue-row"
				data-testid="reports-queue-item"
				data-report-id={reportCase.primaryReportId}
			>
				<label class="bulk-select">
					<input
						form="bulk-dismiss"
						type="checkbox"
						name="reportId"
						value={reportCase.primaryReportId}
						checked={selectedReportIds.includes(reportCase.primaryReportId)}
						onchange={(event) => {
							selectedReportIds = event.currentTarget.checked
								? [...selectedReportIds, reportCase.primaryReportId]
								: selectedReportIds.filter((id) => id !== reportCase.primaryReportId);
							bulkConfirming = false;
						}}
					/>Select case for dismissal
				</label>
				<details
					class="queue-row__details"
					use:openDetailsInitially={Boolean(
						data.actReportId &&
						(data.actReportId === reportCase.primaryReportId ||
							reportCase.members.some((member) => member.reportId === data.actReportId))
					)}
					ontoggle={(event) => onToggle(event, reportCase.primaryReportId)}
				>
					<summary class="queue-row__summary">
						<span class="summary-copy">
							<span class="who">{reportCase.targetLabel}</span>
							<span class="meta">
								Severity {Math.round(reportCase.severity)} · {reportCase.openCount} open · {reportCase.reasonLabels.join(
									', '
								)} ·
								{reportCase.historySummary}
							</span>
							<span class="meta">
								Reported by {reportCase.members[0]?.reporterDisplayName ?? 'Unknown'}{reportCase
									.members[0]?.freeText
									? ` · ${reportCase.members[0].freeText.slice(0, 100)}`
									: ''}
							</span>
						</span>
						<span class="age">
							{reportCase.queueAgeLabel}
						</span>
					</summary>

					<div class="case-body">
						<div data-testid="report-context">
							{#each reportCase.members as member (member.reportId)}
								{#if member.freeText}
									<blockquote>
										<p>{member.freeText}</p>
										<footer>{member.reporterDisplayName} · {member.queueAgeLabel}</footer>
									</blockquote>
								{/if}
							{/each}

							<div data-testid="report-history">
								<h2>Earlier reports</h2>
								<p>{reportCase.historySummary}</p>
								{#if reportCase.priorReports.length === 0}
									<p>No earlier reports.</p>
								{:else}
									<ul>
										{#each reportCase.priorReports as prior (prior.reportId)}
											<li>
												{formatAdminDateTime(prior.createdAt)} · {prior.reasonLabel} · {prior.status}
											</li>
										{/each}
									</ul>
								{/if}
							</div>

							{#if evidenceError[reportCase.primaryReportId] && evidenceError[reportCase.primaryReportId] !== 'loading'}
								<p role="alert">{evidenceError[reportCase.primaryReportId]}</p>
							{:else if !loaded}
								<p>Loading the reported content…</p>
							{:else}
								{#if loaded.threadMessages?.length}
									{@const reportedBodies = reportCase.members
										.map((member) => member.freeText)
										.filter((text): text is string => Boolean(text))}
									<div data-testid="report-thread-context" class="thread">
										<h2>Reported thread</h2>
										{#if !expandedThreads[reportCase.primaryReportId] && loaded.threadMessages.length > 10}
											<button
												type="button"
												class="text-button"
												onclick={() =>
													(expandedThreads = {
														...expandedThreads,
														[reportCase.primaryReportId]: true
													})}
											>
												Show earlier messages
											</button>
										{/if}
										<ul>
											{#each visibleThreadMessages(loaded.threadMessages, reportedBodies, Boolean(expandedThreads[reportCase.primaryReportId])) as message, index (`${message.sentAt}-${index}`)}
												<li
													class:reporter={message.isReporter}
													class:reported={!message.isReporter}
													class:highlight={reportedBodies.includes(message.body)}
												>
													<span class="role">{message.isReporter ? 'Reporter' : 'Reported'}</span>
													<strong>{message.senderDisplayName}</strong>
													<p>{message.body}</p>
													<time datetime={message.sentAt}>
														{formatAdminDateTime(message.sentAt)}
													</time>
												</li>
											{/each}
										</ul>
									</div>
								{/if}
								{#if loaded.reviewRemoved}
									<p>This review was removed, so the original text is gone.</p>
								{:else if loaded.review}
									<div data-testid="report-review-context">
										<h2>Reported review</h2>
										<p>{loaded.review.rating} stars</p>
										{#if loaded.review.body}<p>{loaded.review.body}</p>{/if}
										{#if loaded.review.replyBody}<p>Reply: {loaded.review.replyBody}</p>{/if}
									</div>
								{/if}
								{#if loaded.profile}
									<div data-testid="report-profile-context">
										<PublicProfileView profile={loaded.profile} previewMode={true} readOnly />
									</div>
								{/if}
								{#if loaded.photo}
									<p>Photo belonging to {loaded.photo.ownerDisplayName}.</p>
								{/if}
							{/if}
						</div>

						<div class="decision">
							{#snippet decision(item: (typeof reportCase.members)[number])}
								<div data-testid="moderation-action-picker">
									<p data-testid="moderation-action-note">
										Choose what happens to the reported party. They'll see your reason.
									</p>
									{#if allowed.length}
										<p class="consequence">
											{moderationConsequence(actionFor(item.reportId, allowed[0] ?? 'suspend'))}
										</p>
									{/if}
									<form
										method="POST"
										action="?/act"
										use:enhance={() => {
											acting = true;
											return async ({ result, update }) =>
												afterAction(
													update,
													result.type,
													result.type === 'success' ? actionResultMessage(result.data) : undefined,
													`/admin/audit?targetType=report&targetId=${item.reportId}`
												);
										}}
									>
										<input type="hidden" name="reportId" value={item.reportId} />
										<label for={`action-${item.reportId}`}>Action</label>
										<select
											id={`action-${item.reportId}`}
											name="action"
											onchange={(event) => {
												chosenAction = {
													...chosenAction,
													[item.reportId]: event.currentTarget.value
												};
											}}
										>
											{#each allowed as kind (kind)}
												<option value={kind}>
													{reportActionOptionLabel(kind, reportCase.reportedPartyDisplayName)}
												</option>
											{/each}
										</select>
										{#if fieldError(form, 'action', { key: 'reportId', value: item.reportId })}
											<p role="alert">
												{fieldError(form, 'action', { key: 'reportId', value: item.reportId })}
											</p>
										{/if}
										<AdminReasonField
											id={`reason-${item.reportId}`}
											name="reason"
											label="Action reason"
											error={fieldError(form, 'reason', { key: 'reportId', value: item.reportId })}
											presets={REPORT_REASON_PRESETS}
										/>
										{#if reportCase.members.length > 1}
											<label class="check">
												<input type="checkbox" name="resolveSiblings" value="on" />
												{siblingOpenReportsLabel('mark', reportCase.members.length - 1)}
											</label>
										{/if}
										<div class="decision-actions">
											<Button type="submit" variant="danger" loading={acting}>
												Confirm {moderationActionTitle(
													actionFor(item.reportId, allowed[0] ?? 'suspend')
												)}
											</Button>
											<a href={reportsQueueWithoutActHref(data.filter, data.page)}>Cancel</a>
										</div>
									</form>
									<form
										method="POST"
										action="?/dismiss"
										use:enhance={() => {
											dismissing = true;
											return async ({ result, update }) =>
												afterAction(
													update,
													result.type,
													result.type === 'success' ? actionResultMessage(result.data) : undefined,
													`/admin/audit?targetType=report&targetId=${item.reportId}`
												);
										}}
									>
										<input type="hidden" name="reportId" value={item.reportId} />
										<AdminReasonField
											id={`note-${item.reportId}`}
											name="note"
											label="Dismissal note"
											error={fieldError(form, 'note', { key: 'reportId', value: item.reportId })}
											presets={['No policy violation', 'Duplicate of another report']}
											previewLead="The reporter will see:"
										/>
										{#if reportCase.members.length > 1}
											<label class="check">
												<input type="checkbox" name="resolveSiblings" value="on" />
												{siblingOpenReportsLabel('dismiss', reportCase.members.length - 1)}
											</label>
										{/if}
										<Button type="submit" variant="secondary" loading={dismissing}>
											Dismiss report
										</Button>
									</form>
									{#if reportCase.targetType === 'profile' || reportCase.targetType === 'photo' || reportCase.targetType === 'review'}
										<a
											href={`/admin/moderation?action=${allowed[0] ?? 'unpublish'}&targetId=${reportCase.targetId}`}
										>
											Moderate…
										</a>
									{/if}
								</div>
							{/snippet}
							{#each reportCase.members as item (item.reportId)}
								{#if item.reportId === reportCase.primaryReportId}
									{#if data.actReportId === item.reportId || !data.actReportId}
										<p class="reporters">
											{item.reporterDisplayName} · {item.reasonLabel} · {item.queueAgeLabel}
										</p>
										{@render decision(item)}
									{/if}
								{:else}
									<div data-report-id={item.reportId}>
										<p class="reporters">
											{item.reporterDisplayName} · {item.reasonLabel} · {item.queueAgeLabel}
										</p>
										{#if data.actReportId === item.reportId}
											{@render decision(item)}
										{:else}
											<a href={`/admin/reports?act=${item.reportId}`}>Take action on this report</a>
										{/if}
									</div>
								{/if}
							{/each}
						</div>
					</div>
				</details>
			</article>
		{/each}
	</div>

	{#if data.pageCount > 1}
		<nav class="pager" aria-label="Reports pages">
			{#each Array.from({ length: data.pageCount }, (_, index) => index + 1) as pageNumber (pageNumber)}
				<a
					href={reportsQueuePageHref(data.filter, pageNumber)}
					aria-current={pageNumber === data.page ? 'page' : undefined}
				>
					{pageNumber}
				</a>
			{/each}
		</nav>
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
		margin: 0;
	}
	.statline,
	.empty,
	.meta,
	.age,
	.consequence,
	.reporters {
		color: var(--color-stone);
	}
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
		align-items: end;
		margin: var(--space-md) 0;
	}
	.toolbar label {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 0.8125rem;
		font-weight: 700;
	}
	.toolbar--hidden {
		display: none;
	}
	.filter-toggle {
		margin-top: var(--space-sm);
		min-height: 44px;
		padding: 8px 14px;
		border-radius: var(--radius-md);
		border: 1px solid var(--color-stone);
		background: var(--color-paper);
		font-weight: 700;
		cursor: pointer;
	}
	.toolbar input,
	.decision select {
		min-height: 44px;
		width: auto;
		padding: 8px 12px;
		border-radius: var(--radius-md);
		border: 1px solid var(--color-stone);
		background: var(--color-paper);
		font: inherit;
	}
	.decision select {
		appearance: none;
		padding-right: 2.5rem;
		background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='m3 6 5 5 5-5' fill='none' stroke='%23501F3B' stroke-width='2'/%3E%3C/svg%3E");
		background-repeat: no-repeat;
		background-size: 1rem;
		background-position: right 0.75rem center;
	}
	.queue-list {
		display: flex;
		flex-direction: column;
		gap: var(--space-md);
	}
	.bulk-dismiss {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-sm);
		padding: var(--space-md);
		background: var(--color-paper);
		border-radius: var(--radius-md);
	}
	.bulk-dismiss input {
		min-height: 44px;
		flex: 1 1 16rem;
		min-width: 0;
		padding: 0 var(--space-sm);
		border: 1px solid var(--color-stone);
		border-radius: var(--radius-md);
		font: inherit;
	}
	.bulk-select {
		display: inline-flex;
		align-items: center;
		gap: var(--space-xs);
		min-height: 44px;
		padding: 0 var(--space-md);
		font-size: 0.875rem;
	}
	.bulk-select input {
		width: 20px;
		height: 20px;
	}
	.queue-row {
		background: var(--color-paper);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-ambient-rest);
	}
	.queue-row__summary {
		display: flex;
		justify-content: space-between;
		gap: var(--space-md);
		align-items: flex-start;
		padding: var(--space-md);
		cursor: pointer;
		list-style: none;
		min-height: 44px;
	}
	.queue-row__summary::-webkit-details-marker {
		display: none;
	}
	.queue-row__summary::after {
		content: '';
		width: 0.5rem;
		height: 0.5rem;
		border-right: 2px solid currentColor;
		border-bottom: 2px solid currentColor;
		transform: rotate(45deg);
		flex-shrink: 0;
	}
	.queue-row__details[open] .queue-row__summary::after {
		transform: rotate(225deg);
	}
	.queue-row:hover .queue-row__summary {
		background: var(--color-blush);
	}
	.queue-row__summary:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.summary-copy {
		display: flex;
		flex-direction: column;
		gap: 2px;
		flex: 1;
		min-width: 0;
	}
	@media (max-width: 767px) {
		.queue-row__summary {
			flex-direction: column;
			align-items: stretch;
		}
		.age {
			width: 100%;
			justify-content: space-between;
			white-space: normal;
			flex-wrap: wrap;
		}
		.summary-copy .meta {
			line-height: 1.4;
		}
	}
	.who {
		font-weight: 700;
	}
	.age {
		display: flex;
		align-items: center;
		gap: var(--space-xs);
		white-space: nowrap;
		font-size: 0.8125rem;
	}
	.case-body {
		display: grid;
		gap: var(--space-lg);
		padding: 0 var(--space-md) var(--space-md);
		min-width: 0;
		max-width: 100%;
	}
	.case-body > * {
		min-width: 0;
		max-width: 100%;
	}
	@media (min-width: 960px) {
		.case-body {
			grid-template-columns: minmax(0, 1.4fr) minmax(16rem, 1fr);
		}
	}
	blockquote {
		margin: 0 0 var(--space-md);
		padding: var(--space-md);
		background: var(--color-blush);
		max-width: 100%;
		overflow-wrap: anywhere;
		word-break: break-word;
	}
	blockquote p,
	blockquote footer {
		margin: 0;
	}
	blockquote footer {
		margin-top: var(--space-xs);
		color: var(--color-stone);
		font-size: 0.8125rem;
	}
	.thread ul {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
	}
	.thread li {
		max-width: 80%;
		padding: var(--space-sm);
		border-radius: var(--radius-md);
		background: var(--color-blush);
	}
	.thread li.reporter {
		align-self: flex-end;
		background: var(--color-paper);
		border: 1px solid var(--color-divider);
	}
	.thread li.highlight {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.role {
		display: block;
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--color-stone);
	}
	.decision {
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
	}
	.decision form,
	.decision-actions {
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
	}
	.check {
		display: flex;
		gap: var(--space-sm);
		align-items: flex-start;
		min-height: 44px;
	}
	.text-button,
	.decision a {
		color: var(--color-peach-deep);
		min-height: 44px;
		display: inline-flex;
		align-items: center;
	}
	.text-button {
		border: none;
		background: transparent;
		font: inherit;
		font-weight: 700;
		cursor: pointer;
		padding: 0;
	}
	.pager {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-xs);
		margin-top: var(--space-lg);
	}
	.pager a {
		min-width: 44px;
		min-height: 44px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--radius-pill);
		text-decoration: none;
		color: var(--color-ink);
		border: 1px solid var(--color-divider);
	}
	.pager a[aria-current='page'] {
		background: var(--color-peach-deep);
		color: var(--color-paper);
		border-color: var(--color-peach-deep);
	}
	.form-message {
		color: var(--color-error);
	}
</style>
