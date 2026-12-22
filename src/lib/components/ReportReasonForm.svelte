<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import { REPORT_REASON_OPTIONS, type ReportReasonValue } from '$lib/safety/report-flow';

	let {
		busy = false,
		id = 'profile-report',
		thread = false,
		onSubmit
	}: {
		busy?: boolean;
		id?: string;
		thread?: boolean;
		onSubmit?: (input: { reason: ReportReasonValue; freeText?: string }) => void | Promise<void>;
	} = $props();

	let localReason = $state<ReportReasonValue | null>(null);
	let localFreeText = $state('');

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy || !localReason) return;
		const freeText = localFreeText.trim();
		await onSubmit?.({ reason: localReason, ...(freeText ? { freeText } : {}) });
	}
</script>

<form class="report-form" data-testid="report-reason-form" onsubmit={submit}>
	<fieldset class="report-form__reasons" disabled={busy}>
		<legend class="label">Report reason</legend>
		{#each REPORT_REASON_OPTIONS as option (option.value)}
			<label class="reason-row" data-testid={`report-reason-${option.value}`}>
				<input
					class="reason-radio"
					type="radio"
					name="reason"
					value={option.value}
					bind:group={localReason}
				/>
				<span>{option.label}</span>
			</label>
		{/each}
	</fieldset>

	<label class="report-form__details" for={`${id}-free-text`}>
		<span class="label">Tell us more (optional)</span>
		<textarea
			id={`${id}-free-text`}
			class="report-form__textarea"
			maxlength="2000"
			rows="4"
			bind:value={localFreeText}
			disabled={busy}
			data-testid={thread ? 'thread-report-free-text' : 'report-free-text'}></textarea>
	</label>
	<span class="report-form__submit" data-testid={thread ? 'thread-report-submit' : 'report-submit'}>
		<Button type="submit" disabled={busy || !localReason}>Submit report</Button>
	</span>
	{#if !localReason}<p class="label" role="status">Choose a reason to continue.</p>{/if}
</form>

<style>
	.report-form {
		display: grid;
		gap: var(--space-md);
		min-width: 0;
		width: 100%;
	}
	.report-form__reasons {
		display: grid;
		border: 0;
		padding: 0;
		margin: 0;
		min-width: 0;
		gap: var(--space-xs);
	}
	.report-form__reasons legend {
		margin-bottom: var(--space-xs);
	}
	/* Whole row is the target; the radio is a clear 20 px mark, not a 13 px native dot (P-06). */
	.reason-row {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		min-height: 48px;
		padding: var(--space-sm) var(--space-md);
		border: 1px solid var(--color-divider);
		border-radius: var(--radius-md);
		background: var(--color-paper);
		color: var(--color-ink);
		cursor: pointer;
	}
	/* 20 px mark the row can be checked with, not a hidden native dot (P-06). */
	.reason-radio {
		flex: none;
		width: 20px;
		height: 20px;
		margin: 0;
		appearance: none;
		border: 2px solid var(--color-stone);
		border-radius: 50%;
		background: var(--color-paper);
	}
	.reason-row:has(input:checked) {
		border-color: var(--color-ink);
		box-shadow: inset 0 0 0 1px var(--color-ink);
	}
	.reason-radio:checked {
		border-color: var(--color-ink);
		background: radial-gradient(circle, var(--color-ink) 0 4px, var(--color-paper) 5px);
	}
	.reason-row:has(input:focus-visible) {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.report-form__reasons:disabled .reason-row {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.report-form__submit {
		display: grid;
	}
	.report-form__details {
		display: grid;
		gap: var(--space-xs);
	}
	.report-form__details .label {
		font-family: var(--font-label-family);
		font-size: var(--font-label-size);
		font-weight: var(--font-label-weight);
		color: var(--color-ink);
	}
	.report-form__textarea {
		min-width: 0;
		width: 100%;
		background: var(--color-paper);
		border: 1px solid var(--color-stone);
		border-radius: var(--radius-md);
		padding: 16px var(--space-md);
		font-family: var(--font-body-family);
		font-size: var(--font-body-size);
		color: var(--color-ink);
		min-height: 120px;
		resize: vertical;
	}
	.report-form__textarea:focus {
		border: 2px solid var(--color-peach-deep);
		outline: none;
		box-shadow: 0 0 0 3px var(--color-focus-ring);
	}
	.report-form__textarea:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
</style>
