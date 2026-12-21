<script lang="ts">
	import Card from '$lib/components/Card.svelte';
	import BillingRecovery from '../billing-recovery.svelte';

	let { data }: { data: { recoverable?: boolean; error?: string } } = $props();
</script>

<svelte:head>
	<title>Complete payment method — Peach Finder</title>
</svelte:head>

<main class="page" data-testid="billing-payment-complete-page">
	<Card>
		{#if data.error}
			<BillingRecovery restartPrimary={data.recoverable !== false} detail={data.error} />
		{:else}
			<p class="body">Completing your payment method…</p>
		{/if}
	</Card>
</main>

<style>
	.page {
		max-width: 28rem;
		margin: 0 auto;
		padding: var(--space-xl) var(--space-md);
		display: grid;
		gap: var(--space-lg);
	}
</style>
