<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Input from '$lib/components/Input.svelte';
	import { formatRand } from '$lib/format-rand';

	type Rail = 'card' | 'paystack_eft' | 'open_banking' | 'voucher' | 'manual_eft';
	type Progress = {
		outcome: 'paid' | 'partial' | 'credited' | 'declined' | 'pending';
		remainingDueCents?: number;
	};
	type BankDetails = {
		bankName: string;
		accountName: string;
		accountNumber: string;
		branchCode: string;
		accountType: 'current' | 'savings';
	};
	type EftInstructions = {
		reference: string;
		amountDueCents: number;
		payByLabel: string;
	};

	let {
		lineItem,
		rails,
		voucherIssuers,
		bankDetails,
		openEftReference = null,
		priceLabel,
		submitLabel,
		testId,
		onSettled
	}: {
		lineItem: 'listing' | 'featuring';
		rails: Array<{ id: Rail; label: string }>;
		voucherIssuers: Array<{ id: string; label: string }>;
		bankDetails: BankDetails | null;
		/** An EFT reference already issued for this line item, so the provider sees it again. */
		openEftReference?: EftInstructions | null;
		priceLabel: string;
		submitLabel: string;
		testId: string;
		onSettled: (progress: Progress) => void;
	} = $props();

	const RAIL_HELP: Record<Rail, string> = {
		card: 'Charged to your saved card now.',
		paystack_eft: 'Pay from your bank on our payment partner’s secure page.',
		open_banking: 'Approve the payment in your banking app.',
		voucher: 'Use a 1Voucher, OTT or BluVoucher PIN. Any value above the price becomes credit.',
		manual_eft:
			'Transfer from your bank with the reference we give you. Takes up to 2 business days.'
	};

	let selected = $state<Rail | null>(null);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let eft = $state<EftInstructions | null>(null);
	let voucher = $state<{ invoiceId: string; amountDueCents: number } | null>(null);
	let voucherIssuer = $state('');
	let voucherPin = $state('');
	let copied = $state(false);
	let choosingAnotherRail = $state(false);

	const chosen = $derived(selected ?? rails[0]?.id ?? null);
	const showingEft = $derived(choosingAnotherRail ? null : (eft ?? openEftReference));

	function chooseAnotherRail() {
		choosingAnotherRail = true;
		eft = null;
		voucher = null;
		error = null;
	}

	function errorMessage(body: unknown, fallback: string): string {
		const message = (body as { error?: { message?: string } } | null)?.error?.message;
		return message ?? fallback;
	}

	async function startPayment() {
		if (!chosen) return;
		error = null;
		busy = true;
		try {
			const res = await fetch('/api/billing/top-ups', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ lineItem, rail: chosen })
			});
			const body = await res.json().catch(() => null);
			if (!res.ok) {
				error = errorMessage(body, 'Could not start that payment. Try again.');
				return;
			}
			const step = body.data as
				| { kind: 'settled'; progress: Progress }
				| { kind: 'redirect'; url: string }
				| {
						kind: 'eft_instructions';
						reference: string;
						amountDueCents: number;
						payBy: string;
				  }
				| { kind: 'voucher_form'; invoiceId: string; amountDueCents: number };
			if (step.kind === 'settled') {
				onSettled(step.progress);
			} else if (step.kind === 'redirect') {
				window.location.href = step.url;
			} else if (step.kind === 'eft_instructions') {
				choosingAnotherRail = false;
				eft = {
					reference: step.reference,
					amountDueCents: step.amountDueCents,
					payByLabel: new Date(step.payBy).toLocaleDateString('en-ZA', {
						day: 'numeric',
						month: 'long',
						year: 'numeric'
					})
				};
			} else {
				voucher = { invoiceId: step.invoiceId, amountDueCents: step.amountDueCents };
				voucherIssuer = voucherIssuers[0]?.id ?? '';
			}
		} catch {
			error = 'Could not start that payment. Check your connection and try again.';
		} finally {
			busy = false;
		}
	}

	async function redeem(event: SubmitEvent) {
		event.preventDefault();
		if (!voucher) return;
		error = null;
		busy = true;
		try {
			const res = await fetch(`/api/billing/top-ups/${voucher.invoiceId}/voucher`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ issuer: voucherIssuer, pin: voucherPin })
			});
			const body = await res.json().catch(() => null);
			voucherPin = '';
			if (!res.ok) {
				error = errorMessage(body, 'That voucher could not be used. Try again.');
				return;
			}
			onSettled(body.data as Progress);
		} catch {
			error = 'Could not check that voucher. Check your connection and try again.';
		} finally {
			busy = false;
		}
	}

	async function copyReference(reference: string) {
		try {
			await navigator.clipboard.writeText(reference);
			copied = true;
		} catch {
			copied = false;
		}
	}
</script>

<div class="top-up" data-testid={testId}>
	{#if error}
		<p class="error label" role="alert" data-testid={`${testId}-error`}>{error}</p>
	{/if}

	{#if showingEft && bankDetails}
		<div class="eft" data-testid={`${testId}-eft`}>
			<p class="body">
				Transfer <strong>{formatRand(showingEft.amountDueCents)}</strong> to the account below. Use this
				exact reference so we can match your payment:
			</p>
			<p class="reference">
				<span class="reference__value" data-testid={`${testId}-eft-reference`}>
					{showingEft.reference}
				</span>
				<Button variant="secondary" onclick={() => copyReference(showingEft.reference)}>
					{copied ? 'Copied' : 'Copy reference'}
				</Button>
			</p>
			<dl class="bank-details">
				<div>
					<dt class="label">Bank</dt>
					<dd>{bankDetails.bankName}</dd>
				</div>
				<div>
					<dt class="label">Account name</dt>
					<dd>{bankDetails.accountName}</dd>
				</div>
				<div>
					<dt class="label">Account number</dt>
					<dd>{bankDetails.accountNumber}</dd>
				</div>
				<div>
					<dt class="label">Branch code</dt>
					<dd>{bankDetails.branchCode}</dd>
				</div>
				<div>
					<dt class="label">Account type</dt>
					<dd>{bankDetails.accountType === 'current' ? 'Current / cheque' : 'Savings'}</dd>
				</div>
			</dl>
			<p class="body helper">
				Use this reference by {showingEft.payByLabel}. EFT can take up to 2 business days to reach
				us. Your listing stays live during grace — if it was already hidden, it comes back the
				moment we match your payment.
			</p>
			<div class="actions">
				<Button variant="ghost" onclick={chooseAnotherRail}>Choose another way</Button>
			</div>
		</div>
	{:else if voucher}
		<form class="voucher" onsubmit={redeem} data-testid={`${testId}-voucher`}>
			<p class="body">
				{formatRand(voucher.amountDueCents)} is due. A voucher worth more becomes account credit when
				the issuer redeems its full value.
			</p>
			<label class="field">
				<span class="label">Voucher type</span>
				<select class="select" bind:value={voucherIssuer} name="issuer">
					{#each voucherIssuers as issuer (issuer.id)}
						<option value={issuer.id}>{issuer.label}</option>
					{/each}
				</select>
			</label>
			<Input
				id={`${testId}-pin`}
				name="pin"
				label="Voucher PIN"
				inputmode="numeric"
				autocomplete="off"
				maxLength={24}
				bind:value={voucherPin}
				description="The digits on your voucher slip. We never store your PIN."
			/>
			<div class="actions">
				<Button variant="primary" type="submit" loading={busy} disabled={!voucherPin.trim()}>
					Redeem voucher
				</Button>
				<Button variant="ghost" onclick={() => (voucher = null)}>Choose another way</Button>
			</div>
		</form>
	{:else if rails.length === 0}
		<p class="body helper" data-testid={`${testId}-unavailable`}>
			No way to pay is available right now. Try again later.
		</p>
	{:else}
		<fieldset class="rails">
			<legend class="label">How would you like to pay {priceLabel}?</legend>
			{#each rails as rail (rail.id)}
				<label class="rail" class:rail--selected={chosen === rail.id}>
					<input
						type="radio"
						name={`${testId}-rail`}
						value={rail.id}
						checked={chosen === rail.id}
						onchange={() => (selected = rail.id)}
					/>
					<span class="rail__text">
						<span class="rail__label">{rail.label}</span>
						<span class="rail__help">{RAIL_HELP[rail.id]}</span>
					</span>
				</label>
			{/each}
		</fieldset>
		<div class="actions">
			<Button variant="primary" loading={busy} disabled={!chosen} onclick={startPayment}>
				{submitLabel}
			</Button>
		</div>
	{/if}
</div>

<style>
	.top-up {
		display: grid;
		gap: var(--space-md);
	}

	.error {
		margin: 0;
		color: var(--color-error);
	}

	.helper {
		margin: 0;
		color: var(--color-stone);
		max-width: 60ch;
	}

	.rails {
		margin: 0;
		padding: 0;
		border: 0;
		display: grid;
		gap: var(--space-sm);
	}

	.rails legend {
		margin-bottom: var(--space-sm);
		color: var(--color-ink);
		font-weight: 700;
	}

	.rail {
		display: flex;
		gap: var(--space-sm);
		align-items: flex-start;
		min-height: 44px;
		padding: var(--space-sm) var(--space-md);
		border: 1px solid var(--color-divider);
		border-radius: var(--radius-lg);
		cursor: pointer;
	}

	.rail--selected {
		border-color: var(--color-peach-deep);
		background: color-mix(in srgb, var(--color-peach) 18%, var(--color-paper));
	}

	.rail input {
		margin-top: 0.2rem;
		accent-color: var(--color-peach-deep);
		width: 1.1rem;
		height: 1.1rem;
	}

	.rail__text {
		display: grid;
		gap: var(--space-xs);
	}

	.rail__label {
		font-weight: 700;
		color: var(--color-ink);
	}

	.rail__help {
		color: var(--color-stone);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
	}

	.eft,
	.voucher {
		display: grid;
		gap: var(--space-md);
	}

	.eft p,
	.voucher p {
		margin: 0;
	}

	.reference {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
		align-items: center;
	}

	.reference__value {
		font-variant-numeric: tabular-nums;
		font-size: var(--font-title-size);
		font-weight: 700;
		letter-spacing: 0.08em;
		color: var(--color-ink);
	}

	.bank-details {
		margin: 0;
		display: grid;
		gap: var(--space-sm);
	}

	.bank-details div {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--space-sm);
	}

	.bank-details dt {
		color: var(--color-stone);
	}

	.bank-details dd {
		margin: 0;
		color: var(--color-ink);
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.field {
		display: grid;
		gap: var(--space-xs);
	}

	.select {
		min-height: 44px;
		padding: 0 var(--space-md);
		border: 1px solid var(--color-divider);
		border-radius: var(--radius-md);
		background: var(--color-paper);
		color: var(--color-ink);
		font: inherit;
	}
</style>
