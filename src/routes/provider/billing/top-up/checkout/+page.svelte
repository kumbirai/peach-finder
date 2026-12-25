<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Card from '$lib/components/Card.svelte';

	let {
		data,
		form
	}: {
		data: { psp: 'paystack' | 'open_banking'; reference: string };
		form?: { message?: string };
	} = $props();

	const partner = $derived(
		data.psp === 'paystack' ? 'Instant EFT or Capitec Pay' : 'Instant EFT from your banking app'
	);
</script>

<svelte:head>
	<title>Payment partner checkout — Peach Finder</title>
</svelte:head>

<main class="hosted-page" data-testid="billing-fake-checkout">
	<Card>
		<h1 class="headline">{partner}</h1>
		<p class="body">
			This page stands in for the payment partner's checkout in development. Choose how the payment
			ends.
		</p>
		<p class="label partner-note">Reference {data.reference.slice(-8)}</p>
		{#if form?.message}
			<p class="error label" role="alert">{form.message}</p>
		{/if}
		<form method="POST" action="?/complete" class="checkout-form">
			<input type="hidden" name="psp" value={data.psp} />
			<input type="hidden" name="reference" value={data.reference} />
			<input type="hidden" name="outcome" value="success" />
			<label class="webhook-toggle">
				<input type="checkbox" name="deliverWebhook" checked />
				Send the payment webhook (untick to test a lost webhook)
			</label>
			<div class="actions">
				<Button variant="primary" type="submit" testId="fake-checkout-pay">Pay</Button>
			</div>
		</form>
		<form method="POST" action="?/complete" class="checkout-form">
			<input type="hidden" name="psp" value={data.psp} />
			<input type="hidden" name="reference" value={data.reference} />
			<input type="hidden" name="outcome" value="failed" />
			<input type="hidden" name="deliverWebhook" value="on" />
			<Button variant="secondary" type="submit" testId="fake-checkout-fail">Payment fails</Button>
		</form>
		<form method="POST" action="?/complete" class="checkout-form">
			<input type="hidden" name="psp" value={data.psp} />
			<input type="hidden" name="reference" value={data.reference} />
			<input type="hidden" name="outcome" value="abandoned" />
			<Button variant="ghost" type="submit" testId="fake-checkout-cancel">Cancel</Button>
		</form>
	</Card>
</main>

<style>
	.hosted-page {
		min-height: 100vh;
		display: grid;
		place-items: center;
		padding: var(--space-xl) var(--space-md);
		background: color-mix(in srgb, var(--color-ink) 4%, var(--color-paper));
	}

	.partner-note {
		margin: var(--space-md) 0;
		color: var(--color-stone);
	}

	.error {
		color: var(--color-error);
	}

	.checkout-form {
		margin-top: var(--space-md);
	}

	.webhook-toggle {
		display: flex;
		gap: var(--space-sm);
		align-items: center;
		min-height: 44px;
	}

	.actions {
		margin-top: var(--space-sm);
	}
</style>
