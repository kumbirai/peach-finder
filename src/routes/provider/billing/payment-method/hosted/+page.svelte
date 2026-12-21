<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Card from '$lib/components/Card.svelte';
	import BillingRecovery from '../billing-recovery.svelte';

	let {
		data,
		form
	}: {
		data: { invalid: true } | { invalid: false; reference: string; callback: string };
		form?: { message?: string };
	} = $props();
</script>

<svelte:head>
	<title>Secure card capture — Peach Finder payment partner</title>
</svelte:head>

<main class="hosted-page" data-testid="billing-hosted-payment-page">
	<Card>
		{#if data.invalid}
			<BillingRecovery restartPrimary />
		{:else}
			<h1 class="headline">Secure card capture</h1>
			<p class="body">
				This page simulates our payment partner&apos;s hosted checkout. Card details are entered
				here, not on Peach Finder — SAQ-A compliant.
			</p>
			<p class="label partner-note">
				Payment partner checkout · Reference {data.reference.slice(-8)}
			</p>
			{#if form?.message}
				<p class="error label" role="alert">{form.message}</p>
			{/if}
			<form method="POST" action="?/complete">
				<input type="hidden" name="reference" value={data.reference} />
				<input type="hidden" name="callback" value={data.callback} />
				<Button variant="primary" type="submit">Save card securely</Button>
			</form>
		{/if}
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
		color: var(--color-peach-deep);
	}

	.body + :global(.btn) {
		margin-top: var(--space-md);
	}
</style>
