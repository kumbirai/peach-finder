<script lang="ts">
	import BrandIcon from '$lib/components/BrandIcon.svelte';
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import { viewportBand } from '$lib/journey-metrics';
	import { onMount, untrack } from 'svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import Button from '$lib/components/Button.svelte';
	import { formatRand } from '$lib/format-rand';
	import type { CounterpartSummary } from '$lib/messaging/counterpart';
	import MessageComposerInput from '$lib/components/MessageComposerInput.svelte';
	import QuickStartPrompts from '$lib/components/QuickStartPrompts.svelte';
	import { initialComposeDraft } from '$lib/messaging/compose-draft';

	const DRAFT_KEY = (id: string) => `pf_message_draft_${id}`;

	let viewportWidth = $state<number>();

	let {
		data,
		form
	}: {
		data: {
			providerProfileId: string;
			providerName: string;
			counterpart: CounterpartSummary;
			emailVerified: boolean;
			draft: string;
			thread: {
				threadId: string;
				messages: Array<{ id: string; body: string; sentAt: string; senderId: string }>;
			} | null;
			verificationToken: string | null;
		};
		form?: { held?: true; sent?: true; message?: string };
	} = $props();

	let body = $state(
		untrack(() => {
			const stored =
				typeof sessionStorage === 'undefined'
					? null
					: sessionStorage.getItem(DRAFT_KEY(data.providerProfileId));
			return initialComposeDraft(data.draft ?? '', stored);
		})
	);
	let status = $state<'idle' | 'sending' | 'held' | 'sent' | 'error'>('idle');
	let statusMessage = $state('');
	let composerReady = $state(false);

	onMount(() => {
		composerReady = true;
	});

	function handleSubmit(event: SubmitEvent) {
		const formEl = event.currentTarget;
		if (formEl instanceof HTMLFormElement) {
			const field = formEl.elements.namedItem('body');
			if (field instanceof HTMLTextAreaElement) body = field.value;
		}
		status = 'sending';
	}

	let appliedDraft = '';
	$effect(() => {
		const draft = data.draft;
		if (!draft || appliedDraft === draft || body.trim()) return;
		appliedDraft = draft;
		body = draft;
	});

	$effect(() => {
		if (form?.held) {
			status = 'held';
			statusMessage =
				'Verify your email to deliver this message. We will send it automatically once you confirm.';
			if (typeof sessionStorage !== 'undefined') {
				sessionStorage.removeItem(DRAFT_KEY(data.providerProfileId));
			}
		} else if (form?.sent) {
			status = 'sent';
			statusMessage = 'Message sent.';
		} else if (form?.message) {
			status = 'error';
			statusMessage = form.message;
		}
	});

	$effect(() => {
		if (typeof sessionStorage === 'undefined') return;
		const key = DRAFT_KEY(data.providerProfileId);
		if (!body.trim()) {
			sessionStorage.removeItem(key);
			return;
		}
		sessionStorage.setItem(key, body);
	});
</script>

<svelte:window bind:innerWidth={viewportWidth} />

<svelte:head>
	<title>Message {data.providerName} — Peach Finder</title>
</svelte:head>

<main class="page">
	<header class="provider-context" data-testid="compose-provider-context">
		<Avatar name={data.counterpart.name} photoUrl={data.counterpart.photoUrl} size={56} />
		<div class="provider-context__text">
			<h1 class="headline provider-context__title">Message {data.providerName}</h1>
			<p class="provider-context__meta label">
				{#if data.counterpart.availableNow}
					<span class="provider-context__available">
						<BrandIcon name="available" size={17} />Available now
					</span>
				{/if}
				{#if data.counterpart.areaName}<span>{data.counterpart.areaName}</span>{/if}
				{#if data.counterpart.priceFromCents != null}
					<span>From {formatRand(data.counterpart.priceFromCents)}</span>
				{/if}
			</p>
		</div>
		<a class="text-link provider-context__link" href={data.counterpart.profileHref}>View profile</a>
	</header>
	{#if page.url.searchParams.get('emailVerified') === '1'}
		<p class="banner label" role="status">Your email is verified.</p>
	{/if}
	{#if page.url.searchParams.get('messageSent') === '1'}
		<p class="banner label" role="status">Your message was sent.</p>
	{/if}

	{#if !data.emailVerified && !form?.held && status !== 'held'}
		<p class="banner label" role="status">
			Verify your email before your first message sends. It will be held safely until then.
		</p>
		{#if data.verificationToken}
			<Button href="/verify-email?token={data.verificationToken}" variant="secondary">
				Verify email now
			</Button>
		{/if}
	{/if}

	{#if data.thread?.messages.length}
		<ul class="messages" aria-label="Conversation">
			{#each data.thread.messages as msg (msg.id)}
				<li class="message">{msg.body}</li>
			{/each}
		</ul>
	{/if}

	{#if !data.thread?.messages.length}
		<QuickStartPrompts
			composerText={body}
			onSelect={(nextText) => {
				body = nextText;
			}}
		/>
	{/if}

	<form
		class="composer"
		method="POST"
		action="?/send"
		onsubmit={handleSubmit}
		use:enhance={() => {
			status = 'sending';
			return async ({ update }) => {
				try {
					await update();
				} finally {
					status = 'idle';
				}
			};
		}}
		data-composer-ready={composerReady ? 'true' : undefined}
	>
		<input type="hidden" name="viewport" value={viewportBand(viewportWidth)} />
		<MessageComposerInput
			id="message-body"
			label="Your message"
			rows={5}
			bind:value={body}
			onSubmitShortcut={() =>
				document.querySelector<HTMLFormElement>('form.composer')?.requestSubmit()}
			error={status === 'error' ? statusMessage : null}
		/>
		<Button type="submit" variant="primary" disabled={status === 'sending' || !body.trim()}>
			{status === 'sending' ? 'Sending…' : 'Send message'}
		</Button>
	</form>

	{#if form?.held}
		<p class="status label" role="status">
			Verify your email to deliver this message. We will send it automatically once you confirm.
		</p>
	{:else if statusMessage && status !== 'error'}
		<p class="status label" role="status">{statusMessage}</p>
	{/if}
</main>

<style>
	.page {
		max-width: 40rem;
		margin: 0 auto;
		padding: var(--space-xl) var(--space-md);
		display: grid;
		gap: var(--space-lg);
		padding-bottom: 5rem;
	}
	.provider-context {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--space-xs) var(--space-md);
	}
	.provider-context__title {
		margin: 0;
	}
	.provider-context__meta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-xs) var(--space-md);
		margin: var(--space-xs) 0 0;
		color: var(--color-stone);
	}
	.provider-context__available {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--color-pine);
	}
	.provider-context__link {
		grid-column: 2;
		justify-self: start;
	}
	.banner {
		background: var(--color-blush);
		padding: var(--space-md);
		border-radius: var(--radius-lg);
		margin: 0;
	}
	.messages {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-sm);
	}
	.message {
		background: var(--color-paper);
		padding: var(--space-md);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-ambient-rest);
	}
	.composer {
		display: grid;
		gap: var(--space-md);
	}
	@media (min-width: 768px) {
		.composer :global(button[type='submit']) {
			justify-self: end;
		}
	}
	.status {
		color: var(--color-stone);
		margin: 0;
	}
</style>
