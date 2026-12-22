<script lang="ts">
	import { viewportBand } from '$lib/journey-metrics';
	import Button from '$lib/components/Button.svelte';
	import Input from '$lib/components/Input.svelte';

	let viewportWidth = $state<number>();

	let {
		data,
		form
	}: {
		data: { token: string | null; returnTo: string; alreadyVerified: boolean };
		form?: { message?: string; email?: string; resent?: boolean; scope?: 'resend' };
	} = $props();

	let email = $state('');
	const noticeRole = $derived(form?.resent ? 'status' : 'alert');
</script>

<svelte:window bind:innerWidth={viewportWidth} />

<svelte:head>
	<title>Verify your email — Peach Finder</title>
</svelte:head>

<main class="page">
	<h1 class="headline">Verify your email</h1>
	<p class="body">Confirm your email address to send your first message.</p>

	{#if form?.message}
		<p class="label" role={noticeRole}>{form.message}</p>
	{/if}

	{#if data.alreadyVerified}
		<p class="label" role="status">This email is already verified.</p>
		<Button href="/messages" variant="primary">Go to Messages</Button>
	{:else if data.token}
		<form method="POST" action="?/confirm">
			<input type="hidden" name="viewport" value={viewportBand(viewportWidth)} />
			<input type="hidden" name="token" value={data.token} />
			<input type="hidden" name="returnTo" value={data.returnTo} />
			<Button type="submit" variant="primary">Verify email</Button>
		</form>
	{:else}
		<p class="label">Check your inbox for the verification link.</p>
	{/if}

	{#if !data.alreadyVerified}
		<form class="resend" method="POST" action="?/resend">
			<Input
				id="verify-email-address"
				name="email"
				type="email"
				label="Email"
				autocomplete="email"
				bind:value={email}
				error={form?.scope === 'resend' && !form.resent ? (form.message ?? '') : ''}
			/>
			<Button type="submit" variant="secondary">Send a fresh email</Button>
		</form>
	{/if}
</main>

<style>
	.page {
		max-width: 28rem;
		margin: 0 auto;
		padding: var(--space-xl) var(--space-md);
		display: grid;
		gap: var(--space-lg);
	}
	.resend {
		display: grid;
		gap: var(--space-md);
	}
</style>
