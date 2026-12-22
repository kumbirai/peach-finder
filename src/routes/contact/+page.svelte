<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Input from '$lib/components/Input.svelte';
	import Textarea from '$lib/components/Textarea.svelte';
	import { enhance } from '$app/forms';

	let {
		form
	}: {
		form?: {
			message?: string;
			sent?: boolean;
			issues?: Array<{ path: string; message: string }>;
		};
	} = $props();

	let name = $state('');
	let email = $state('');
	let message = $state('');
	let showFreshForm = $state(false);
	let submitting = $state(false);

	const sent = $derived(Boolean(form?.sent) && !showFreshForm);

	function fieldError(path: string): string {
		return form?.issues?.find((issue) => issue.path === path)?.message ?? '';
	}
</script>

<svelte:head>
	<title>Contact us — Peach Finder</title>
	<meta
		name="description"
		content="Get in touch with the Peach Finder team about your account, privacy, or platform questions."
	/>
</svelte:head>

<main class="page" data-testid="contact-page">
	<header class="intro">
		<h1 class="headline">Contact us</h1>
		<p class="lede body">
			Questions about Peach Finder, your data, or these policies? Send a message and we will reply
			to the email you provide.
		</p>
	</header>

	{#if sent}
		<section class="sent-panel" aria-labelledby="contact-sent-heading" data-testid="contact-sent">
			<h2 id="contact-sent-heading" class="headline">Message sent</h2>
			<p class="success label" role="status">
				Thanks — your message is on its way. We typically reply within two business days.
			</p>
			<Button type="button" variant="secondary" onclick={() => (showFreshForm = true)}>
				Send another message
			</Button>
		</section>
	{:else if form?.message}
		<p class="error label" role="alert">{form.message}</p>
	{/if}

	{#if !sent}
		<form
			class="form"
			method="POST"
			use:enhance={() => {
				submitting = true;
				return async ({ update }) => {
					await update();
					submitting = false;
				};
			}}
			data-testid="contact-form"
		>
			<div class="hp" aria-hidden="true">
				<label for="company">Company</label>
				<input id="company" name="company" type="text" tabindex="-1" autocomplete="off" />
			</div>

			<Input
				id="contact-name"
				name="name"
				label="Your name"
				autocomplete="name"
				required
				bind:value={name}
				error={fieldError('name')}
			/>
			<Input
				id="contact-email"
				name="email"
				type="email"
				label="Email"
				autocomplete="email"
				required
				bind:value={email}
				error={fieldError('email')}
			/>
			<Textarea
				id="contact-message"
				name="message"
				label="Message"
				rows={6}
				required
				maxLength={2000}
				placeholder="How can we help?"
				bind:value={message}
				error={fieldError('message')}
			/>
			<Button type="submit" variant="primary" disabled={submitting}>
				{submitting ? 'Sending…' : 'Send message'}
			</Button>
		</form>
	{/if}
</main>

<style>
	.page {
		max-width: 32rem;
		margin: 0 auto;
		padding: var(--space-xl) var(--space-md) calc(6rem + env(safe-area-inset-bottom, 0px));
		display: grid;
		gap: var(--space-lg);
	}
	.intro {
		display: grid;
		gap: var(--space-sm);
	}
	.lede {
		margin: 0;
		color: var(--color-stone);
	}
	.form {
		display: grid;
		gap: var(--space-md);
	}
	.sent-panel {
		display: grid;
		gap: var(--space-md);
		padding: var(--space-lg);
		border-radius: var(--radius-lg);
		background: var(--color-paper);
		box-shadow: var(--shadow-ambient-rest);
	}
	.sent-panel .headline {
		margin: 0;
		font-size: 1.25rem;
	}
	.success {
		color: var(--color-pine);
		margin: 0;
	}
	.error {
		color: var(--color-peach-deep);
		margin: 0;
	}
	.hp {
		position: absolute;
		left: -10000px;
		width: 1px;
		height: 1px;
		overflow: hidden;
	}
</style>
