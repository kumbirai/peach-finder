<script lang="ts">
	import { enhance } from '$app/forms';
	import { tick } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import AdminReasonField from '$lib/components/AdminReasonField.svelte';
	import OverdueChip from '$lib/components/OverdueChip.svelte';
	import PublicProfileView from '$lib/components/PublicProfileView.svelte';
	import { fieldError, formMessage } from '$lib/admin/action-result';
	import { adminDocumentTitle } from '$lib/admin/admin-document-title';
	import { focusFirstInvalid } from '$lib/admin/focus-invalid';
	import { IDENTITY_REJECT_PRESETS } from '$lib/admin/reason-presets';
	import { showAdminToast } from '$lib/admin/admin-toast';
	import type { PublicProfile } from '$lib/types/profile';
	import Avatar from '$lib/components/Avatar.svelte';
	import Disclosure from '$lib/components/Disclosure.svelte';
	import { documentReviewClick } from './document-review';

	let { data, form } = $props();

	let dismissedRejectCaseId = $state<string | null>(null);
	const rejectOpenFor = $derived(
		data.rejectCaseId && data.rejectCaseId !== dismissedRejectCaseId ? data.rejectCaseId : null
	);
	let rejectReason = $state('');
	let rejectOpener = $state<HTMLElement | null>(null);

	$effect(() => {
		const caseId = rejectOpenFor;
		if (!caseId) return;
		void tick().then(() => document.getElementById(`reject-${caseId}`)?.focus());
	});
	let docsNoteFor = $state<string | null>(null);
	let viewedCases = $state<Record<string, boolean>>({});
	let checks = $state<Record<string, { name: boolean; photo: boolean; expiry: boolean }>>({});
	let confirmCaseId = $state<string | null>(null);
	let lightbox = $state<{ src: string; alt: string } | null>(null);
	let dialogEl = $state<HTMLDialogElement | null>(null);

	$effect(() => {
		if (!lightbox || !dialogEl || dialogEl.open) return;
		dialogEl.showModal();
	});
	let approving = $state(false);
	let rejecting = $state(false);

	function checklistReady(caseId: string): boolean {
		const row = checks[caseId];
		return Boolean(viewedCases[caseId] && row?.name && row?.photo && row?.expiry);
	}

	function setCheck(caseId: string, key: 'name' | 'photo' | 'expiry', checked: boolean) {
		const current = checks[caseId] ?? { name: false, photo: false, expiry: false };
		checks = { ...checks, [caseId]: { ...current, [key]: checked } };
	}
	let docPreviewUrls = $state<Record<string, string>>({});
	let docLoading = $state<string | null>(null);
	let docError = $state<string | null>(null);

	async function fetchDocUrl(photoId: string, force = false): Promise<string> {
		if (!force && docPreviewUrls[photoId]) return docPreviewUrls[photoId]!;
		const res = await fetch(`/admin/api/media/identity-doc-url/${photoId}`);
		if (!res.ok) throw new Error('Could not open documents.');
		const body = (await res.json()) as { data: { url: string } };
		docPreviewUrls = { ...docPreviewUrls, [photoId]: body.data.url };
		return body.data.url;
	}

	async function openDocuments(caseId: string, photoIds: string[]) {
		if (
			documentReviewClick({
				openCaseId: docsNoteFor,
				loadingCaseId: docLoading,
				caseId
			}) === 'ignore'
		) {
			return;
		}
		docsNoteFor = caseId;
		docError = null;
		if (!photoIds.length) {
			docError = 'No documents attached to this case.';
			return;
		}

		docLoading = caseId;
		try {
			for (const photoId of photoIds) {
				await fetchDocUrl(photoId, true);
			}
			viewedCases = { ...viewedCases, [caseId]: true };
		} catch {
			docError = 'Could not open documents. Try again in a moment.';
		} finally {
			docLoading = null;
		}
	}

	async function refreshDocPreview(photoId: string): Promise<void> {
		docError = null;
		docLoading = photoId;
		try {
			const next = { ...docPreviewUrls };
			delete next[photoId];
			docPreviewUrls = next;
			await fetchDocUrl(photoId, true);
		} catch {
			docError = 'This document link expired. We fetched a new link — try again.';
		} finally {
			docLoading = null;
		}
	}

	function onLightboxKey(event: KeyboardEvent) {
		if (event.key === 'Escape') lightbox = null;
	}

	function statsLabel(hours: number | null): string {
		if (hours === null) return 'no pending cases';
		if (hours < 24) return `avg age ${Math.round(hours)} hours`;
		const days = Math.round(hours / 24);
		return `avg age ${days} day${days === 1 ? '' : 's'}`;
	}
</script>

<svelte:head>
	<title>{adminDocumentTitle('Identity queue', data.stats.pendingCount)}</title>
</svelte:head>

<svelte:window onkeydown={onLightboxKey} />

<main class="admin-panel admin-panel--top" data-testid="admin-identity-queue">
	<h1 class="headline">Identity review queue</h1>
	<p class="statline">
		{data.stats.pendingCount} pending · {statsLabel(data.stats.avgAgeHours)} ·
		{data.stats.overdueCount} overdue
	</p>

	{#if form?.message && !rejectOpenFor}
		<p class="form-message" role="alert">{form.message}</p>
	{/if}
	<div class="queue-list">
		{#if data.queue.length === 0}
			<p class="body admin-empty">Identity queue is empty. Nothing pending review.</p>
		{:else}
			{#each data.queue as item (item.caseId)}
				{@const profile = item.profile as PublicProfile}
				<article class="queue-row" data-testid="identity-queue-case" data-case-id={item.caseId}>
					<div class="queue-row__top">
						<Avatar name={item.displayName} />
						<div>
							<div class="queue-row__who">{item.displayName}</div>
							<div class="queue-row__meta">ID photo + selfie submitted</div>
						</div>
						<span class="queue-row__age" class:overdue={item.overdue} data-testid="queue-age">
							{#if item.overdue}<OverdueChip />{/if}
							{item.queueAgeLabel}
						</span>
					</div>

					<div class="queue-row__body">
						<Button
							type="button"
							variant="secondary"
							ariaExpanded={docsNoteFor === item.caseId}
							onclick={() => openDocuments(item.caseId, item.docPhotoIds)}
							ariaLabel={`View submitted documents for ${item.displayName}`}
						>
							{docLoading === item.caseId ? 'Opening…' : 'View submitted documents'}
						</Button>
						{#if docError && docsNoteFor === item.caseId}
							<p class="form-message" role="alert" data-testid="identity-doc-error">{docError}</p>
						{/if}
						{#if docsNoteFor === item.caseId}
							<p class="verify-copy admin-inline-note">
								These links expire after 5 minutes. Opening them is recorded in the audit log.
								<button
									type="button"
									class="hide-docs"
									onclick={() => {
										if (docsNoteFor === item.caseId) docsNoteFor = null;
									}}
								>
									Hide documents
								</button>
							</p>
							{#if item.docPhotoIds.length > 0}
								<div class="doc-grid" data-testid="identity-doc-preview">
									{#each item.docPhotoIds as photoId, index (photoId)}
										{#if docPreviewUrls[photoId]}
											<figure class="doc-frame">
												<button
													type="button"
													class="zoom"
													onclick={() =>
														(lightbox = {
															src: docPreviewUrls[photoId] ?? '',
															alt: index === 0 ? 'Government ID' : 'Selfie'
														})}
												>
													<img
														src={docPreviewUrls[photoId]}
														alt={index === 0 ? 'Government ID' : 'Selfie'}
														onerror={() => void refreshDocPreview(photoId)}
													/>
												</button>
												<figcaption>{index === 0 ? 'ID photo' : 'Selfie'}</figcaption>
											</figure>
										{/if}
									{/each}
									<figure class="doc-frame">
										<button
											type="button"
											class="zoom"
											onclick={() =>
												(lightbox = {
													src:
														profile.photos.find((photo) => photo.isPrimary)?.url ??
														profile.photos[0]?.url ??
														'',
													alt: `Profile photo of ${item.displayName}`
												})}
										>
											<img
												src={profile.photos.find((photo) => photo.isPrimary)?.url ??
													profile.photos[0]?.url ??
													''}
												alt={`Profile photo of ${item.displayName}`}
											/>
										</button>
										<figcaption>Profile photo</figcaption>
									</figure>
								</div>
								<fieldset class="checklist">
									<legend>Reviewer checklist</legend>
									<label>
										<input
											type="checkbox"
											checked={checks[item.caseId]?.name ?? false}
											onchange={(event) =>
												setCheck(item.caseId, 'name', event.currentTarget.checked)}
										/> Name matches the document
									</label>
									<label>
										<input
											type="checkbox"
											checked={checks[item.caseId]?.photo ?? false}
											onchange={(event) =>
												setCheck(item.caseId, 'photo', event.currentTarget.checked)}
										/> Photo matches the selfie
									</label>
									<label>
										<input
											type="checkbox"
											checked={checks[item.caseId]?.expiry ?? false}
											onchange={(event) =>
												setCheck(item.caseId, 'expiry', event.currentTarget.checked)}
										/> Document is not expired
									</label>
								</fieldset>
							{/if}
						{/if}
					</div>

					<div class="profile-context" data-testid="identity-queue-profile">
						<div class="profile-summary" data-testid="identity-profile-summary">
							<Avatar
								name={profile.displayName}
								photoUrl={profile.photos.find((photo) => photo.isPrimary)?.url ??
									profile.photos[0]?.url ??
									null}
								size={56}
							/>
							<div>
								<p class="profile-summary__meta">
									{profile.area?.name ?? 'No area set'} ·
									{profile.services.length
										? profile.services.map((service) => service.name).join(', ')
										: 'No services yet'}
								</p>
							</div>
						</div>
						<Disclosure summary="Show full profile">
							<PublicProfileView {profile} previewMode={true} readOnly />
						</Disclosure>
					</div>

					{#if rejectOpenFor === item.caseId}
						<form
							class="reject-reason admin-inline-field"
							method="POST"
							action="?/reject"
							use:enhance={() => {
								rejecting = true;
								const name = item.displayName;
								return async ({ result, update }) => {
									await update();
									rejecting = false;
									await tick();
									focusFirstInvalid();
									if (result.type === 'success') {
										dismissedRejectCaseId = item.caseId;
										rejectReason = '';
										showAdminToast(`${name} was not approved.`, {
											href: `/admin/audit?targetType=verification_case&targetId=${item.caseId}`,
											label: 'View audit'
										});
									}
								};
							}}
						>
							<input type="hidden" name="caseId" value={item.caseId} />
							<AdminReasonField
								id={`reject-${item.caseId}`}
								name="reason"
								label="Rejection reason"
								bind:value={rejectReason}
								error={fieldError(form, 'reason') || formMessage(form)}
								presets={IDENTITY_REJECT_PRESETS}
							/>
							<div class="queue-row__actions">
								<Button
									type="submit"
									variant="danger"
									loading={rejecting}
									testId="identity-reject-confirm"
								>
									Confirm rejection
								</Button>
								<Button
									variant="ghost"
									href="/admin/identity"
									onclick={() => rejectOpener?.focus()}
								>
									Cancel
								</Button>
							</div>
						</form>
					{:else}
						<div class="queue-row__actions">
							{#if confirmCaseId === item.caseId}
								<form
									method="POST"
									action="?/approve"
									use:enhance={() => {
										approving = true;
										const name = item.displayName;
										return async ({ result, update }) => {
											await update();
											approving = false;
											if (result.type === 'success') {
												confirmCaseId = null;
												showAdminToast(`${name} approved.`);
											}
										};
									}}
								>
									<input type="hidden" name="caseId" value={item.caseId} />
									<input type="hidden" name="documentsViewed" value="yes" />
									<input type="hidden" name="checklistComplete" value="yes" />
									<p class="confirm-copy">
										Approve {item.displayName}? They'll get the Identity verified badge.
									</p>
									<Button type="submit" variant="primary" loading={approving}>
										Confirm approval
									</Button>
									<Button type="button" variant="ghost" onclick={() => (confirmCaseId = null)}>
										Back
									</Button>
								</form>
							{:else}
								<div class="approve-control">
									<Button
										type="button"
										variant="primary"
										disabled={!checklistReady(item.caseId)}
										onclick={() => (confirmCaseId = item.caseId)}
									>
										Approve
									</Button>
								</div>
							{/if}
							<Button
								variant="secondary"
								href={`/admin/identity?reject=${item.caseId}`}
								testId="identity-reject-open"
								onclick={(event) => {
									rejectOpener =
										event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
								}}
							>
								Reject
							</Button>
						</div>
						{#if !viewedCases[item.caseId] && confirmCaseId !== item.caseId}
							<p class="hint">Open the documents to approve.</p>
						{/if}
					{/if}
				</article>
			{/each}
		{/if}
	</div>
</main>

{#if lightbox}
	<dialog
		class="lightbox"
		bind:this={dialogEl}
		aria-label={lightbox.alt}
		onclose={() => (lightbox = null)}
	>
		<button type="button" class="lightbox-close" onclick={() => dialogEl?.close()}>Close</button>
		<img src={lightbox.src} alt={lightbox.alt} />
	</dialog>
{/if}

<style>
	.admin-panel {
		padding: 0 var(--space-lg) var(--space-xl);
	}
	.profile-summary {
		display: flex;
		align-items: center;
		gap: var(--space-md);
	}
	.profile-summary__meta {
		margin: 2px 0 0;
		color: var(--color-stone);
		font-size: 0.875rem;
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

	.admin-empty {
		margin-top: var(--space-md);
	}

	.queue-list {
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
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--space-md);
	}

	.queue-row__who {
		font-weight: 600;
	}

	.queue-row__meta {
		font-size: 0.8125rem;
		color: var(--color-stone);
		margin-top: 2px;
	}

	.queue-row__age {
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--color-stone);
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}

	.queue-row__age.overdue {
		color: var(--color-error);
	}

	.queue-row__body {
		margin-top: var(--space-sm);
		font-size: 0.9375rem;
		color: var(--color-ink);
	}

	.queue-row__actions {
		display: flex;
		gap: var(--space-sm);
		margin-top: var(--space-md);
		flex-wrap: wrap;
		align-items: flex-start;
	}
	.queue-row__actions :global(.btn) {
		min-height: 44px;
	}

	.admin-inline-note {
		margin-top: 6px;
		font-size: 0.8125rem;
		color: var(--color-stone);
	}

	.admin-inline-field {
		margin-top: var(--space-sm);
	}

	.verify-copy {
		margin: 0;
	}

	.hide-docs {
		margin-left: var(--space-sm);
		padding: 0;
		border: none;
		background: transparent;
		color: var(--color-peach-deep);
		font: inherit;
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 0.2em;
		cursor: pointer;
	}

	.profile-context {
		margin-top: var(--space-md);
		padding-top: var(--space-md);
		border-top: 1px solid var(--color-divider);
	}

	.doc-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
		gap: var(--space-sm);
		margin-top: var(--space-sm);
	}

	.doc-frame {
		margin: 0;
	}

	.doc-frame img {
		width: 100%;
		border-radius: var(--radius-md);
		border: 1px solid var(--color-divider);
		display: block;
	}

	.doc-frame figcaption {
		font-size: 0.75rem;
		color: var(--color-stone);
		margin-top: 4px;
	}

	.form-message {
		color: var(--color-error);
		margin: var(--space-sm) 0;
	}

	.statline {
		margin-top: var(--space-xs);
		color: var(--color-stone);
	}

	.checklist {
		margin: var(--space-sm) 0 0;
		padding: var(--space-sm);
		border: 1px solid var(--color-divider);
		border-radius: var(--radius-md);
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.checklist label {
		display: flex;
		gap: 8px;
		align-items: center;
		min-height: 44px;
	}

	.zoom {
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		background: none;
		cursor: zoom-in;
	}

	.zoom:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}

	.hint,
	.confirm-copy {
		margin: var(--space-xs) 0 0;
		font-size: 0.875rem;
		color: var(--color-stone);
	}

	.lightbox {
		max-width: min(72rem, calc(100vw - 2rem));
		border: 0;
		border-radius: var(--radius-md);
		padding: var(--space-md);
		background: var(--color-paper);
	}

	.lightbox img {
		display: block;
		max-width: 100%;
		max-height: 80vh;
		margin: 0 auto;
	}

	.lightbox::backdrop {
		background: color-mix(in srgb, var(--color-ink) 72%, transparent);
	}

	.lightbox-close {
		margin-bottom: var(--space-sm);
		min-height: 44px;
	}
</style>
