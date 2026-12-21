<script lang="ts">
	import { enhance } from '$app/forms';
	import { tick, untrack } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import Input from '$lib/components/Input.svelte';
	import AdminReasonField from '$lib/components/AdminReasonField.svelte';
	import { adminDocumentTitle } from '$lib/admin/admin-document-title';
	import { focusFirstInvalid } from '$lib/admin/focus-invalid';
	import { moderationFieldErrors } from '$lib/admin/moderation-form';
	import {
		moderationActionTitle,
		moderationConfirmLine,
		moderationAuditHref,
		moderationConsequence,
		moderationTargetNotFoundMessage,
		type ModerationActionKind
	} from '$lib/admin/moderation-copy';
	import { MODERATION_REASON_PRESETS } from '$lib/admin/reason-presets';
	import { parseAdminTargetId } from '$lib/admin/target-id';
	import { fieldErrorMap, formMessage } from '$lib/admin/action-result';
	import { showAdminToast } from '$lib/admin/admin-toast';

	let { data, form } = $props();

	let action = $state<ModerationActionKind>(untrack(() => data.initialAction));
	let targetId = $state(untrack(() => data.initialTargetId));
	let reason = $state('');
	let removeReplyOnly = $state(false);
	let confirming = $state(false);
	let submitting = $state(false);
	let clientErrors = $state<Record<string, string>>({});
	let preview = $state<{
		displayName: string;
		email: string | null;
		roleLabel: string;
		listingLabel: string | null;
		openReportsCount: number;
		subject: string;
	} | null>(null);
	let previewError = $state('');
	let previewLoading = $state(false);
	let accountQuery = $state('');
	let accountResults = $state<Array<{ id: string; displayName: string; email: string | null }>>([]);
	let accountSearchError = $state('');
	let accountSearchLoading = $state(false);
	let accountSearchRequest = 0;

	$effect(() => {
		if (form?.action) action = form.action as ModerationActionKind;
		if (typeof form?.targetId === 'string') targetId = form.targetId;
		if (typeof form?.reason === 'string') reason = form.reason;
		if (form?.part === 'reply') removeReplyOnly = true;
	});

	const serverFieldErrors = $derived(fieldErrorMap(form));
	const fieldErrors = $derived({ ...clientErrors, ...serverFieldErrors });
	const failureMessage = $derived(
		form?.success || Object.keys(fieldErrors).length > 0 ? '' : formMessage(form)
	);

	const targetLabel = $derived.by(() => {
		switch (action) {
			case 'remove_photo':
				return 'Photo ID';
			case 'remove_review':
				return 'Review ID';
			case 'unpublish':
			case 'revoke_badge':
				return 'Provider profile ID';
			case 'suspend':
			case 'reinstate':
				return 'User ID';
			default:
				return 'Target ID';
		}
	});
	const searchableTarget = $derived(
		action === 'unpublish' || action === 'revoke_badge'
			? 'provider_profile'
			: action === 'suspend' || action === 'reinstate'
				? 'user'
				: null
	);

	async function searchTargets() {
		const request = ++accountSearchRequest;
		accountResults = [];
		accountSearchError = '';
		if (!searchableTarget || accountQuery.trim().length < 2) {
			accountSearchError = 'Enter at least two characters of a name or email.';
			return;
		}
		accountSearchLoading = true;
		try {
			const params = new URLSearchParams({ q: accountQuery.trim(), target: searchableTarget });
			const response = await fetch(`/admin/api/trust/moderation/search?${params}`);
			if (!response.ok) throw new Error('Search failed');
			const body = (await response.json()) as { data: { results: typeof accountResults } };
			if (request !== accountSearchRequest) return;
			accountResults = body.data.results;
			if (accountResults.length === 0) accountSearchError = 'No matching accounts found.';
		} catch {
			if (request === accountSearchRequest)
				accountSearchError = 'Could not search accounts. Try again.';
		} finally {
			if (request === accountSearchRequest) accountSearchLoading = false;
		}
	}

	let previewRequest = 0;

	function invalidatePreview() {
		accountSearchRequest += 1;
		accountResults = [];
		accountSearchError = '';
		previewRequest += 1;
		preview = null;
		previewError = '';
		previewLoading = false;
		confirming = false;
	}

	async function loadPreview() {
		const request = ++previewRequest;
		previewError = '';
		preview = null;
		const parsed = parseAdminTargetId(targetId);
		if (!parsed.ok) {
			previewError = parsed.message;
			return;
		}
		const lookupAction = action;
		previewLoading = true;
		try {
			const response = await fetch(
				`/admin/api/trust/moderation/preview?action=${encodeURIComponent(lookupAction)}&targetId=${encodeURIComponent(parsed.id)}`
			);
			if (request !== previewRequest) return;
			if (!response.ok) {
				previewError =
					response.status === 404
						? moderationTargetNotFoundMessage(lookupAction)
						: 'Could not look up that ID. Try again.';
				return;
			}
			const body = (await response.json()) as { data: NonNullable<typeof preview> };
			if (request !== previewRequest) return;
			preview = body.data;
		} catch {
			if (request === previewRequest) previewError = 'Could not look up that ID. Try again.';
		} finally {
			if (request === previewRequest) previewLoading = false;
		}
	}

	async function beginConfirm() {
		clientErrors = moderationFieldErrors({ action, targetId, reason });
		await tick();
		if (Object.keys(clientErrors).length > 0) {
			focusFirstInvalid();
			return;
		}
		if (!preview) await loadPreview();
		if (!preview) {
			document.getElementById('moderation-target')?.focus();
			return;
		}
		confirming = true;
	}

	const confirmLine = $derived(
		preview
			? moderationConfirmLine(action, preview, reason)
			: `${moderationActionTitle(action)} this target? ${moderationConsequence(action)}`
	);
</script>

<svelte:head>
	<title>{adminDocumentTitle('Moderation')}</title>
</svelte:head>

<main class="admin-panel admin-panel--top" data-testid="admin-moderation-panel">
	<h1 class="headline">Moderation</h1>
	<p class="body intro">
		Take an action on a profile, photo, review or account. The person affected is notified with your
		reason.
	</p>

	{#if failureMessage}
		<p class="form-message" role="alert">{failureMessage}</p>
	{/if}
	{#if form?.success}
		<p class="form-message form-message--ok" role="status">{formMessage(form)}</p>
	{/if}

	<form
		class="form"
		method="POST"
		action="?/moderate"
		use:enhance={({ cancel }) => {
			if (!confirming) {
				cancel();
				void beginConfirm();
				return;
			}
			submitting = true;
			return async ({ result, update }) => {
				await update({ reset: false });
				submitting = false;
				confirming = false;
				await tick();
				focusFirstInvalid();
				if (result.type === 'success' && result.data?.success) {
					const message = String(result.data.message ?? 'Moderation action recorded.');
					if (result.data.canUndo && result.data.targetId) {
						const userId = String(result.data.targetId);
						showAdminToast(
							message,
							{ href: `/admin/audit?targetType=user&targetId=${userId}`, label: 'View audit' },
							{
								label: 'Undo',
								run: () => {
									void fetch('/admin/api/trust/moderation/reinstate', {
										method: 'POST',
										headers: { 'content-type': 'application/json' },
										body: JSON.stringify({
											userId,
											reason: 'Undone from the moderation confirmation.'
										})
									}).then(() =>
										showAdminToast('Reinstate requested. Check the audit log if it does not apply.')
									);
								}
							}
						);
					} else {
						showAdminToast(message, {
							href: moderationAuditHref(action, String(result.data.targetId ?? targetId)),
							label: 'View audit'
						});
					}
				}
			};
		}}
	>
		<label class="field-label" for="moderation-action">Action</label>
		<select
			id="moderation-action"
			name="action"
			class="field-select"
			bind:value={action}
			onchange={invalidatePreview}
		>
			{#each data.actions as option (option.value)}
				<option value={option.value}>{option.label}</option>
			{/each}
		</select>
		{#if fieldErrors.action}
			<p class="field-error" role="alert">{fieldErrors.action}</p>
		{/if}
		<p class="note">{moderationConsequence(action)}</p>
		{#if searchableTarget}
			<div class="account-search">
				<label class="field-label" for="moderation-account-search">
					Find account by name or email
				</label>
				<div class="account-search__row">
					<input
						id="moderation-account-search"
						class="field-input"
						type="search"
						bind:value={accountQuery}
						maxlength="100"
						onkeydown={(event) => {
							if (event.key === 'Enter') {
								event.preventDefault();
								void searchTargets();
							}
						}}
					/>
					<button
						type="button"
						class="lookup"
						disabled={accountSearchLoading}
						onclick={searchTargets}
					>
						{accountSearchLoading ? 'Searching…' : 'Search accounts'}
					</button>
				</div>
				{#if accountSearchError}<p class="field-error" role="status">{accountSearchError}</p>{/if}
				{#if accountResults.length}
					<ul class="account-search__results">
						{#each accountResults as account (account.id)}
							<li>
								<button
									type="button"
									onclick={() => {
										targetId = account.id;
										invalidatePreview();
										void loadPreview();
									}}
								>
									{account.displayName}{account.email ? ` · ${account.email}` : ''}
								</button>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		{/if}

		<Input
			id="moderation-target"
			name="targetId"
			label={targetLabel}
			bind:value={targetId}
			error={fieldErrors.targetId ?? ''}
			onInput={invalidatePreview}
			onBlur={() => void loadPreview()}
		/>
		<button type="button" class="lookup" onclick={() => void loadPreview()}>
			{previewLoading ? 'Looking up…' : 'Look up this ID'}
		</button>

		{#if preview}
			<article class="target-card" data-testid="moderation-target-preview">
				<h2>{preview.displayName}</h2>
				<p>
					{preview.subject}
					{#if preview.email}· {preview.email}{/if}
					· {preview.roleLabel}
					{#if preview.listingLabel}· {preview.listingLabel}{/if}
				</p>
				<p>
					{preview.openReportsCount} open report{preview.openReportsCount === 1 ? '' : 's'}
				</p>
			</article>
		{:else if previewError}
			<p class="field-error" role="alert">{previewError}</p>
		{/if}

		{#if action === 'remove_review'}
			<label class="check">
				<input type="checkbox" name="part" value="reply" bind:checked={removeReplyOnly} />
				Remove only the provider's reply
			</label>
		{/if}

		<AdminReasonField
			id="moderation-reason"
			name="reason"
			label="Reason"
			bind:value={reason}
			error={fieldErrors.reason ?? ''}
			presets={MODERATION_REASON_PRESETS}
		/>

		{#if confirming}
			<p class="confirm" data-testid="moderation-confirm">{confirmLine}</p>
			<div class="actions">
				<Button type="submit" variant="danger" loading={submitting}>
					Confirm {moderationActionTitle(action)}
				</Button>
				<Button type="button" variant="ghost" onclick={() => (confirming = false)}>Back</Button>
			</div>
		{:else}
			<Button type="submit" variant="danger">Record action</Button>
		{/if}
	</form>
</main>

<style>
	.account-search {
		display: grid;
		gap: var(--space-xs);
	}
	.account-search__row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
	}
	.account-search__row .field-input {
		flex: 1 1 14rem;
		min-width: 0;
		min-height: 48px;
		padding: 0 var(--space-md);
		border: 1px solid var(--color-stone);
		border-radius: var(--radius-md);
		background: var(--color-paper);
		color: var(--color-ink);
		font: inherit;
	}
	.account-search__results {
		list-style: none;
		margin: 0;
		padding: 0;
		border: 1px solid var(--color-divider);
		border-radius: var(--radius-md);
		background: var(--color-paper);
	}
	.account-search__results button {
		width: 100%;
		min-height: 44px;
		padding: var(--space-sm) var(--space-md);
		border: 0;
		background: transparent;
		color: var(--color-ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.account-search__results button:hover {
		background: var(--color-blush);
	}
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
	.intro,
	.note {
		color: var(--color-stone);
		max-width: 40rem;
	}
	.form {
		display: flex;
		flex-direction: column;
		gap: var(--space-md);
		max-width: 36rem;
		margin-top: var(--space-lg);
	}
	.field-label {
		font-weight: 700;
		font-size: 0.8125rem;
	}
	.field-select {
		min-height: 48px;
		padding: 12px 16px;
		border-radius: var(--radius-md);
		border: 1px solid var(--color-stone);
		background: var(--color-paper);
		font: inherit;
	}
	.field-select:focus-visible,
	.lookup:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.lookup {
		align-self: flex-start;
		min-height: 44px;
		border: none;
		background: transparent;
		color: var(--color-peach-deep);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	.target-card {
		padding: var(--space-md);
		border-radius: var(--radius-md);
		background: var(--color-blush);
	}
	.target-card h2,
	.target-card p {
		margin: 0;
	}
	.target-card p {
		margin-top: var(--space-xs);
		color: var(--color-stone);
	}
	.check {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		min-height: 44px;
	}
	.confirm {
		margin: 0;
		font-weight: 600;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
		align-items: center;
	}
	.form-message {
		color: var(--color-error);
	}
	.form-message--ok {
		color: var(--color-pine);
	}
	.field-error {
		margin: 0;
		color: var(--color-error);
		font-size: 0.875rem;
	}
</style>
