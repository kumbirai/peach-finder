<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Input from '$lib/components/Input.svelte';
	import { enhanceWhileSubmitting } from '$lib/forms/submit-pending';
	import { enhance } from '$app/forms';
	import { tick } from 'svelte';

	let {
		data,
		form
	}: {
		data: {
			token: string;
			tokenState: string;
			tokenMessage: string | null;
		};
		form?: {
			message?: string;
			token?: string;
			issues?: Array<{ path: string; message: string }>;
		};
	} = $props();

	let newPassword = $state('');
	let confirmPassword = $state('');
	let submitting = $state(false);
	const token = $derived(form?.token ?? data.token);
	const showTerminal = $derived(
		data.tokenState !== 'ready' || Boolean(form?.message && !form.issues?.length)
	);
	const terminalMessage = $derived(
		form?.message && !form.issues?.length
			? form.message
			: (data.tokenMessage ?? 'This reset link is invalid or has expired.')
	);

	function issueFor(path: string): string {
		return form?.issues?.find((issue) => issue.path === path)?.message ?? '';
	}

	$effect(() => {
		const first = form?.issues?.[0];
		if (!first || showTerminal) return;
		void tick().then(() => document.getElementById(first.path)?.focus());
	});
</script>

<svelte:head>
	<title>Choose a new password — Peach Finder</title>
</svelte:head>

<main class="page">
	<h1 class="headline">
		{showTerminal ? 'This reset link is no longer usable' : 'Choose a new password'}
	</h1>

	{#if showTerminal}
		<p class="error label" role="alert">{terminalMessage}</p>
		<Button href="/forgot-password" variant="primary">Request a new link</Button>
	{:else}
		<p class="body intro">Use at least 8 characters with letters and numbers.</p>
		<form
			class="form"
			method="POST"
			use:enhance={enhanceWhileSubmitting((value) => {
				submitting = value;
			})}
		>
			<input type="hidden" name="token" value={token} />
			<Input
				id="newPassword"
				name="newPassword"
				type="password"
				label="New password"
				bind:value={newPassword}
				autocomplete="new-password"
				error={issueFor('newPassword')}
			/>
			<Input
				id="confirmPassword"
				name="confirmPassword"
				type="password"
				label="Confirm password"
				bind:value={confirmPassword}
				autocomplete="new-password"
				error={issueFor('confirmPassword')}
			/>
			<Button type="submit" variant="primary" loading={submitting}>
				{submitting ? 'Updating…' : 'Update password'}
			</Button>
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
	.intro {
		color: var(--color-stone);
		margin: 0;
	}
	.form {
		display: grid;
		gap: var(--space-md);
	}
	.error {
		color: var(--color-peach-deep);
		margin: 0;
	}
</style>
