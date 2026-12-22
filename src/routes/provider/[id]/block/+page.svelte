<script lang="ts">
	import { enhance } from '$app/forms';
	import Button from '$lib/components/Button.svelte';
	import Card from '$lib/components/Card.svelte';

	let { data, form } = $props();
</script>

<svelte:head>
	<title>Block {data.displayName} — Peach Finder</title>
</svelte:head>

<main>
	<h1 class="headline">Block {data.displayName}?</h1>
	<Card>
		{#if form?.blocked}
			<p role="status">{data.displayName} is blocked. Neither of you can send new messages.</p>
			<div class="actions">
				<Button href="/profile#blocked-heading">Manage blocked people</Button>
				<Button href={data.profilePath} variant="secondary">Back to profile</Button>
			</div>
		{:else}
			<p>
				Blocking stops new messages in both directions. You can undo this from your Account page.
			</p>
			{#if form?.message}
				<p role="alert">{form.message}</p>
			{/if}
			<form method="POST" use:enhance class="actions">
				<Button type="submit" variant="danger">Confirm block</Button>
				<Button href={data.profilePath} variant="secondary">Cancel</Button>
			</form>
		{/if}
	</Card>
</main>

<style>
	main {
		max-width: 40rem;
		margin: 0 auto;
		padding: var(--space-xl) var(--space-md);
		overflow-wrap: anywhere;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
	}
</style>
