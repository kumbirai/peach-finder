<script lang="ts">
	import { enhance } from '$app/forms';
	import Button from '$lib/components/Button.svelte';
	import Input from '$lib/components/Input.svelte';
	import Textarea from '$lib/components/Textarea.svelte';
	import AdminSelect from '$lib/components/AdminSelect.svelte';
	import { adminDocumentTitle } from '$lib/admin/admin-document-title';
	import { formatAdminDate, formatAdminDateTime } from '$lib/admin/admin-datetime';
	import { fieldErrorMap, formMessage } from '$lib/admin/action-result';
	import { formatRand } from '$lib/format-rand';

	let { data, form } = $props();

	type Line = (typeof data.suggested)[number];

	const errors = $derived(fieldErrorMap(form));
	const message = $derived(formMessage(form));
	const lineErrorFor = (lineId: string) =>
		form && 'lineId' in form && form.lineId === lineId ? message : '';
	const pageError = $derived(form && 'lineId' in form && form.lineId ? '' : message);

	let targets = $state<Record<string, 'suggested' | 'reference' | 'credit'>>({});
	let busy = $state<string | null>(null);

	function targetFor(line: Line): 'suggested' | 'reference' | 'credit' {
		return targets[line.id] ?? (line.state === 'suggested' ? 'suggested' : 'reference');
	}

	function submitting(key: string) {
		return () => {
			busy = key;
			return async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => {
				await update({ reset: false });
				busy = null;
			};
		};
	}
</script>

<svelte:head>
	<title>{adminDocumentTitle('Payments', data.suggested.length + data.exceptions.length)}</title>
</svelte:head>

<main class="admin-panel admin-panel--top billing-admin" data-testid="admin-billing-page">
	<h1 class="headline">Payments</h1>
	<p class="body intro">
		Match bank transfers to EFT invoices, work the exceptions, and record refunds for non-card
		payments. Bookkeeping only — nothing here unpublishes or reviews a profile.
	</p>

	{#if data.pause}
		<p class="notice body" role="status" data-testid="admin-billing-holiday">
			Billing holiday on since {formatAdminDateTime(data.pause.startedAt)}: nobody enters grace or
			is unpublished for non-payment. Turn it off in
			<a href="/admin/config">Platform config</a> when payments are running again.
		</p>
	{/if}
	{#if !data.manualEftEnabled}
		<p class="body helper">
			Bank transfer (EFT) is switched off in <a href="/admin/config">Platform config</a>. Lines can
			still be imported for payments that arrive late.
		</p>
	{/if}

	{#if pageError}
		<p class="form-message" role="alert" data-testid="admin-billing-error">{pageError}</p>
	{/if}
	{#if form && 'imported' in form && form.imported}
		<p
			class="form-message form-message--success"
			role="status"
			data-testid="admin-billing-imported"
		>
			Imported {form.imported.imported} line{form.imported.imported === 1 ? '' : 's'}:
			{form.imported.suggested} matched, {form.imported.unmatched} for review.
			{#if form.imported.duplicates}{form.imported.duplicates} already imported.{/if}
			{#if form.imported.skippedDebits}{form.imported.skippedDebits} debits skipped.{/if}
		</p>
		{#if form.imported.errors.length}
			<ul class="row-errors" data-testid="admin-billing-import-errors">
				{#each form.imported.errors as rowError (rowError.row)}
					<li>Row {rowError.row}: {rowError.message}</li>
				{/each}
			</ul>
		{/if}
	{/if}
	{#if form && 'appliedLineId' in form}
		<p class="form-message form-message--success" role="status">Payment applied.</p>
	{/if}
	{#if form && 'dismissedLineId' in form}
		<p class="form-message form-message--success" role="status">Line dismissed.</p>
	{/if}
	{#if form && 'refunded' in form && form.refunded}
		<p class="form-message form-message--success" role="status">
			Refund recorded{form.refunded.fullyRefunded ? ' — invoice fully refunded' : ''}.
		</p>
	{/if}
	{#if form && 'paidOut' in form && form.paidOut}
		<p class="form-message form-message--success" role="status">
			Credit payout recorded. Remaining credit {formatRand(form.paidOut.balanceCents)}.
		</p>
	{/if}

	<section class="section" aria-labelledby="import-heading">
		<h2 class="section-title" id="import-heading">Import bank statement</h2>
		<form
			method="POST"
			action="?/importStatement"
			enctype="multipart/form-data"
			class="stack"
			data-testid="admin-billing-import"
			use:enhance={submitting('import')}
		>
			<label class="field">
				<span class="label">CSV export from the bank</span>
				<input type="file" name="statementFile" accept=".csv,text/csv" />
			</label>
			<Textarea
				id="statement-text"
				name="statementText"
				label="…or paste the CSV"
				error={errors.statement ?? ''}
			/>
			<p class="body helper">
				Needs a date, a description and an amount (or credit) column. Re-importing an overlapping
				statement adds nothing twice.
			</p>
			<div><Button type="submit" loading={busy === 'import'}>Import</Button></div>
		</form>

		<details class="manual-line">
			<summary>Add one line by hand</summary>
			<form
				method="POST"
				action="?/addLine"
				class="stack"
				data-testid="admin-billing-add-line"
				use:enhance={submitting('addLine')}
			>
				<Input
					id="line-date"
					name="postedOn"
					label="Payment date"
					type="date"
					error={errors.postedOn ?? ''}
				/>
				<Input
					id="line-amount"
					name="amount"
					label="Amount (R)"
					inputmode="decimal"
					error={errors.amount ?? ''}
				/>
				<Input
					id="line-description"
					name="description"
					label="Description, exactly as the bank shows it"
					error={errors.description ?? ''}
				/>
				<div><Button type="submit" loading={busy === 'addLine'}>Add line</Button></div>
			</form>
		</details>
	</section>

	{#snippet lineRow(line: Line)}
		<li class="line" data-testid={`admin-billing-line-${line.id}`}>
			<div class="line__facts">
				<p class="line__amount">{formatRand(line.amountCents)}</p>
				<p class="body">{formatAdminDate(line.postedOn)} · {line.description}</p>
				{#if line.matchNote}<p class="body helper">{line.matchNote}</p>{/if}
			</div>
			{#if lineErrorFor(line.id)}
				<p class="field-error" role="alert">{lineErrorFor(line.id)}</p>
			{/if}
			<form
				method="POST"
				action="?/apply"
				class="stack"
				use:enhance={submitting(`apply-${line.id}`)}
			>
				<input type="hidden" name="lineId" value={line.id} />
				<AdminSelect
					id={`target-${line.id}`}
					name="target"
					label="Apply to"
					value={targetFor(line)}
					onchange={(event) =>
						(targets[line.id] = (event.currentTarget as HTMLSelectElement).value as
							'suggested' | 'reference' | 'credit')}
					options={[
						...(line.state === 'suggested'
							? [{ value: 'suggested', label: 'The matched invoice' }]
							: []),
						{ value: 'reference', label: 'An invoice, by payment reference' },
						{ value: 'credit', label: "A provider's account credit" }
					]}
				/>
				{#if targetFor(line) === 'reference'}
					<Input id={`reference-${line.id}`} name="reference" label="Payment reference (PF…)" />
				{:else if targetFor(line) === 'credit'}
					<Input id={`provider-${line.id}`} name="providerProfileId" label="Provider profile id" />
				{/if}
				{#if targetFor(line) !== 'suggested'}
					<Textarea id={`note-${line.id}`} name="note" label="Why it belongs here" />
				{/if}
				<div class="actions">
					<Button type="submit" loading={busy === `apply-${line.id}`}>Apply payment</Button>
				</div>
			</form>
			<details>
				<summary>Not a Peach Finder payment</summary>
				<form
					method="POST"
					action="?/dismiss"
					class="stack"
					use:enhance={submitting(`dismiss-${line.id}`)}
				>
					<input type="hidden" name="lineId" value={line.id} />
					<Textarea id={`dismiss-${line.id}`} name="note" label="Reason" />
					<div>
						<Button type="submit" variant="secondary" loading={busy === `dismiss-${line.id}`}>
							Dismiss line
						</Button>
					</div>
				</form>
			</details>
		</li>
	{/snippet}

	<section class="section" aria-labelledby="suggested-heading">
		<h2 class="section-title" id="suggested-heading">Matched ({data.suggested.length})</h2>
		{#if data.suggested.length === 0}
			<p class="body helper">No matched payments waiting.</p>
		{:else}
			<ul class="lines" data-testid="admin-billing-suggested">
				{#each data.suggested as line (line.id)}{@render lineRow(line)}{/each}
			</ul>
		{/if}
	</section>

	<section class="section" aria-labelledby="exceptions-heading">
		<h2 class="section-title" id="exceptions-heading">
			Needs a decision ({data.exceptions.length})
		</h2>
		{#if data.exceptions.length === 0}
			<p class="body helper">No exceptions.</p>
		{:else}
			<ul class="lines" data-testid="admin-billing-exceptions">
				{#each data.exceptions as line (line.id)}{@render lineRow(line)}{/each}
			</ul>
		{/if}
	</section>

	<section class="section" aria-labelledby="refund-heading">
		<h2 class="section-title" id="refund-heading">Record a refund or credit payout</h2>
		<p class="body helper">
			For bank-transfer, voucher and credit payments. Refund card and Paystack payments from the
			Paystack dashboard. Recording does not move money — make the transfer first.
		</p>
		<div class="two-up">
			<form
				method="POST"
				action="?/recordRefund"
				class="stack"
				data-testid="admin-billing-refund"
				use:enhance={submitting('refund')}
			>
				<Input id="refund-invoice" name="invoiceId" label="Invoice id" />
				<Input
					id="refund-amount"
					name="amount"
					label="Amount (R)"
					inputmode="decimal"
					error={errors.amount ?? ''}
				/>
				<AdminSelect
					id="refund-method"
					name="method"
					label="Refunded as"
					value="bank_transfer"
					options={[
						{ value: 'bank_transfer', label: 'Bank transfer to the provider' },
						{ value: 'credit', label: 'Account credit' }
					]}
				/>
				<Textarea id="refund-reason" name="reason" label="Reason" error={errors.reason ?? ''} />
				<div><Button type="submit" loading={busy === 'refund'}>Record refund</Button></div>
			</form>
			<form
				method="POST"
				action="?/payOutCredit"
				class="stack"
				data-testid="admin-billing-payout"
				use:enhance={submitting('payout')}
			>
				<Input
					id="payout-provider"
					name="providerProfileId"
					label="Provider profile id"
					error={errors.providerProfileId ?? ''}
				/>
				<Input id="payout-amount" name="amount" label="Amount (R)" inputmode="decimal" />
				<Textarea id="payout-reason" name="reason" label="Reason" />
				<div>
					<Button type="submit" variant="secondary" loading={busy === 'payout'}>
						Record credit payout
					</Button>
				</div>
			</form>
		</div>
	</section>

	<section class="section" aria-labelledby="resolved-heading">
		<h2 class="section-title" id="resolved-heading">Recently resolved</h2>
		{#if data.resolved.length === 0}
			<p class="body helper">Nothing resolved yet.</p>
		{:else}
			<ul class="resolved" data-testid="admin-billing-resolved">
				{#each data.resolved as line (line.id)}
					<li>
						<strong>{line.state === 'applied' ? 'Applied' : 'Dismissed'}</strong>
						{formatRand(line.amountCents)} · {formatAdminDate(line.postedOn)} · {line.description}
						{#if line.resolutionNote}<span class="helper"> — {line.resolutionNote}</span>{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</main>

<style>
	.billing-admin {
		display: grid;
		gap: var(--space-xl);
	}

	.intro,
	.helper {
		margin: 0;
		color: var(--color-stone);
		max-width: 70ch;
	}

	.notice {
		margin: 0;
		padding: var(--space-md);
		border-radius: var(--radius-lg);
		background: var(--color-availability-surface);
	}

	.section {
		display: grid;
		gap: var(--space-md);
	}

	.stack {
		display: grid;
		gap: var(--space-sm);
		max-width: 36rem;
	}

	.field {
		display: grid;
		gap: var(--space-xs);
	}

	.lines,
	.resolved,
	.row-errors {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-md);
	}

	.line {
		display: grid;
		gap: var(--space-sm);
		padding: var(--space-md);
		border: 1px solid var(--color-divider);
		border-radius: var(--radius-lg);
		background: var(--color-paper);
	}

	.line__facts p {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.line__amount {
		font-size: var(--font-title-size);
		font-weight: 700;
		color: var(--color-ink);
	}

	.field-error {
		margin: 0;
		color: var(--color-error);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
	}

	.two-up {
		display: grid;
		gap: var(--space-xl);
		grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr));
	}

	.manual-line summary,
	details summary {
		min-height: 44px;
		display: flex;
		align-items: center;
		cursor: pointer;
	}
</style>
