<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Card from '$lib/components/Card.svelte';

	let { data }: { data: { error: string } } = $props();
</script>

<svelte:head>
	<title>Payment check — Peach Finder</title>
</svelte:head>

<main class="page" data-testid="billing-top-up-complete">
	<Card>
		<h1 class="headline">We are checking your payment</h1>
		<p class="body" role="alert">{data.error}</p>
		<Button variant="primary" href="/provider/billing">Back to billing</Button>
	</Card>
</main>

<style>
	.page {
		max-width: 40rem;
		margin: 0 auto;
		padding: var(--space-xl) var(--space-md);
	}

	.body {
		margin: var(--space-md) 0;
		color: var(--color-stone);
	}
</style>
