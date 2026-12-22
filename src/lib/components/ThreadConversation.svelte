<script lang="ts">
	import BrandIcon from '$lib/components/BrandIcon.svelte';
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import Button from '$lib/components/Button.svelte';
	import MessageComposerInput from '$lib/components/MessageComposerInput.svelte';
	import MessageBubble from '$lib/components/MessageBubble.svelte';
	import QuickStartPrompts from '$lib/components/QuickStartPrompts.svelte';
	import ResponseTimeDisclosure from '$lib/components/ResponseTimeDisclosure.svelte';
	import ThreadSafetyPanel from '$lib/components/ThreadSafetyPanel.svelte';
	import { applyDeliveryUpdate } from '$lib/messaging/delivery-label';
	import { fetchThreadPoll } from '$lib/messaging/poll-client';
	import { latestMessageId, mergeThreadMessages } from '$lib/messaging/thread-messages';
	import { MessagingTransport, type ConnectionPhase } from '$lib/messaging/ws-transport';
	import type { ThreadMessage } from '$lib/messaging/types';
	import type { CounterpartSummary } from '$lib/messaging/counterpart';

	/** Brief drops are normal on mobile; only a lasting one earns a banner (M-17). */
	const CONNECTION_NOTICE_DELAY_MS = 3_000;

	let {
		threadId,
		viewerId,
		counterpartName,
		counterpartUserId,
		counterpart,
		initialMessages,
		olderCursor = null,
		backHref = '/messages',
		forcePolling = false,
		showQuickStartPrompts = false,
		showResponseTimeDisclosure = false
	}: {
		threadId: string;
		viewerId: string;
		counterpartName: string;
		counterpartUserId: string;
		counterpart: CounterpartSummary;
		initialMessages: ThreadMessage[];
		olderCursor?: string | null;
		backHref?: string;
		forcePolling?: boolean;
		showQuickStartPrompts?: boolean;
		showResponseTimeDisclosure?: boolean;
	} = $props();

	let messages = $state.raw<ThreadMessage[]>(untrack(() => [...initialMessages]));
	let body = $state('');
	let sending = $state(false);
	let statusMessage = $state('');
	let connectionPhase = $state<ConnectionPhase>('connecting');
	let composerClosed = $state(false);
	let blockedByViewer = $state(false);
	let statusTone = $state<'alert' | 'status'>('alert');
	let threadBodyEl: HTMLDivElement | undefined = $state();
	let connectionNoticeVisible = $state(false);

	// Polling is a settled fallback and shows at once; a reconnect only after it lasts a while.
	$effect(() => {
		const phase = connectionPhase;
		if (phase === 'polling') {
			connectionNoticeVisible = true;
			return;
		}
		connectionNoticeVisible = false;
		if (phase !== 'reconnecting') return;
		const timer = window.setTimeout(() => {
			connectionNoticeVisible = true;
		}, CONNECTION_NOTICE_DELAY_MS);
		return () => window.clearTimeout(timer);
	});
	const showPrompts = $derived(showQuickStartPrompts);
	let historyCursor = $state<string | null>(untrack(() => olderCursor ?? null));
	let loadingOlder = $state(false);
	let newMessagesBelow = $state(false);

	let transport: MessagingTransport | null = null;
	let safetyMenuOpen = $state(false);
	let threadReady = $state(false);
	const safetyPanelId = $derived(`thread-safety-${threadId}`);
	let safetyMenuRoot: HTMLDivElement | undefined = $state();

	$effect(() => {
		if (!safetyMenuOpen) return;
		const onDocumentClick = (event: MouseEvent) => {
			const target = event.target;
			if (!(target instanceof Node)) return;
			if (safetyMenuRoot?.contains(target)) return;
			safetyMenuOpen = false;
		};
		const timer = window.setTimeout(() => {
			document.addEventListener('click', onDocumentClick);
		}, 250);
		return () => {
			window.clearTimeout(timer);
			document.removeEventListener('click', onDocumentClick);
		};
	});

	function scrollToBottom(): void {
		if (!threadBodyEl) return;
		requestAnimationFrame(() => {
			if (!threadBodyEl) return;
			threadBodyEl.scrollTop = threadBodyEl.scrollHeight;
		});
	}

	/** Within a bubble or so of the bottom counts as "watching the latest". */
	function isNearBottom(): boolean {
		if (!threadBodyEl) return true;
		const { scrollTop, scrollHeight, clientHeight } = threadBodyEl;
		return scrollHeight - (scrollTop + clientHeight) < 80;
	}

	async function markReadUpTo(messageId: string): Promise<void> {
		await fetch(`/api/messaging/threads/${threadId}/read`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			credentials: 'same-origin',
			body: JSON.stringify({ upToMessageId: messageId })
		});
	}

	function applyPollPayload(payload: {
		messages: ThreadMessage[];
		deliveredUpdates: Array<{ messageId: string; deliveredAt: string }>;
		readUpdates: Array<{ messageId: string; readAt: string }>;
	}): void {
		// Capture before merging new messages changes the scroll container's height.
		const shouldAutoScroll = payload.messages.length > 0 && isNearBottom();
		messages = mergeThreadMessages(messages, payload.messages);
		for (const update of payload.deliveredUpdates)
			applyDelivered(update.messageId, update.deliveredAt);
		for (const update of payload.readUpdates) applyRead(update.messageId);
		const latestInbound = payload.messages.filter((m) => m.sender.id !== viewerId).at(-1);
		if (latestInbound) void markReadUpTo(latestInbound.id);
		if (shouldAutoScroll) scrollToBottom();
		else if (payload.messages.length > 0) newMessagesBelow = true;
	}

	async function loadOlderMessages(): Promise<void> {
		if (!historyCursor || loadingOlder) return;
		loadingOlder = true;
		const priorHeight = threadBodyEl?.scrollHeight ?? 0;
		const priorTop = threadBodyEl?.scrollTop ?? 0;
		try {
			const response = await fetch(
				`/api/messaging/threads/${threadId}/messages?anchor=before&before=${encodeURIComponent(historyCursor)}`,
				{ credentials: 'same-origin' }
			);
			const json = (await response.json()) as {
				data?: ThreadMessage[];
				meta?: { olderCursor?: string | null };
			};
			if (!response.ok || !json.data?.length) return;
			messages = [...json.data, ...messages];
			historyCursor = json.meta?.olderCursor ?? null;
			await tick();
			if (threadBodyEl) {
				threadBodyEl.scrollTop = threadBodyEl.scrollHeight - priorHeight + priorTop;
			}
		} finally {
			loadingOlder = false;
		}
	}

	async function hydrateInboundFromPoll(
		frame: Extract<import('$lib/messaging/types').WsServerMessage, { type: 'message.sent' }>
	): Promise<void> {
		const priorCursor = latestMessageId(
			messages.filter((m) => m.id !== frame.payload.messageId && !m.id.startsWith('optimistic-'))
		);
		const polled = await fetchThreadPoll(threadId, priorCursor);
		if (!polled) {
			const shouldAutoScroll = isNearBottom();
			messages = mergeThreadMessages(messages, [
				{
					id: frame.payload.messageId,
					threadId,
					body: frame.payload.bodyPreview,
					sentAt: frame.payload.sentAt,
					sender: { id: frame.payload.senderId, displayName: counterpartName },
					outboundDeliveryState: null,
					deliveredAt: null,
					readAt: null
				}
			]);
			transport?.ackMessageReceived(threadId, frame.payload.messageId);
			void markReadUpTo(frame.payload.messageId);
			if (shouldAutoScroll) scrollToBottom();
			return;
		}
		applyPollPayload(polled);
	}

	function applyDelivered(messageId: string, deliveredAt: string): void {
		messages = messages.map((message) => {
			if (message.id !== messageId || message.sender.id !== viewerId) return message;
			const next = { ...message };
			applyDeliveryUpdate(next, 'delivered', deliveredAt);
			return next;
		});
	}

	function applyRead(messageId: string): void {
		messages = messages.map((message) => {
			if (message.id !== messageId || message.sender.id !== viewerId) return message;
			const next = { ...message };
			applyDeliveryUpdate(next, 'read');
			return next;
		});
	}

	onMount(() => {
		threadReady = true;
		transport = new MessagingTransport({
			onServerMessage: (frame) => {
				if (frame.type === 'message.sent' && frame.payload.threadId === threadId) {
					void hydrateInboundFromPoll(frame);
					return;
				}
				if (frame.type === 'message.delivered' && frame.payload.threadId === threadId) {
					applyDelivered(frame.payload.messageId, frame.payload.deliveredAt);
					return;
				}
				if (frame.type === 'message.read' && frame.payload.threadId === threadId) {
					applyRead(frame.payload.messageId);
				}
			},
			onPollMessages: ({ messages: polled, deliveredUpdates, readUpdates }) => {
				applyPollPayload({
					messages: polled as ThreadMessage[],
					deliveredUpdates,
					readUpdates
				});
			},
			onCatchUp: async () => {
				const polled = await fetchThreadPoll(threadId, latestMessageId(messages));
				if (!polled) throw new Error('catch-up failed');
				applyPollPayload(polled);
				return polled.cursor;
			},
			onConnectionPhaseChange: (phase) => {
				connectionPhase = phase;
			}
		});
		transport.setForcePolling(forcePolling);
		transport.start(threadId, latestMessageId(messages));
		const latestInbound = [...messages].reverse().find((m) => m.sender.id !== viewerId);
		if (latestInbound) void markReadUpTo(latestInbound.id);
		scrollToBottom();
	});

	onDestroy(() => transport?.stop());

	async function sendMessage(): Promise<void> {
		const trimmed = body.trim();
		if (!trimmed || sending || composerClosed) return;
		sending = true;
		statusMessage = '';
		statusTone = 'alert';
		messages = messages.filter((message) => message.outboundDeliveryState !== 'failed');

		const optimisticId = `optimistic-${Date.now()}`;
		const optimistic: ThreadMessage = {
			id: optimisticId,
			threadId,
			body: trimmed,
			sentAt: new Date().toISOString(),
			sender: { id: viewerId, displayName: 'You' },
			outboundDeliveryState: 'sending',
			deliveredAt: null,
			readAt: null
		};
		messages = [...messages, optimistic];
		body = '';
		newMessagesBelow = false;
		scrollToBottom();

		try {
			const response = await fetch(`/api/messaging/threads/${threadId}/messages`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				credentials: 'same-origin',
				body: JSON.stringify({ body: trimmed })
			});
			const json = (await response.json()) as {
				data?: { messageId: string };
				error?: { message: string; code?: string };
			};
			if (!response.ok) {
				if (response.status === 404 || json.error?.code === 'THREAD_NOT_FOUND') {
					messages = messages.filter((m) => m.id !== optimisticId);
					composerClosed = true;
					statusTone = 'status';
					statusMessage = 'This conversation can no longer accept messages.';
					return;
				}
				messages = messages.map((message) =>
					message.id === optimisticId ? { ...message, outboundDeliveryState: 'failed' } : message
				);
				body = trimmed;
				statusMessage = json.error?.message ?? 'Could not send message.';
				return;
			}
			messages = messages.map((message) =>
				message.id === optimisticId
					? {
							...message,
							id: json.data?.messageId ?? message.id,
							outboundDeliveryState: 'sent'
						}
					: message
			);
			scrollToBottom();
		} catch {
			messages = messages.map((message) =>
				message.id === optimisticId ? { ...message, outboundDeliveryState: 'failed' } : message
			);
			statusMessage = 'Could not send message.';
			body = trimmed;
		} finally {
			sending = false;
		}
	}
</script>

{#snippet personDetails()}
	<span class="thread-header__details">
		<h1 class="thread-header__name">{counterpartName}</h1>
		{#if counterpart.statusLabel}
			<span
				class="thread-header__status label"
				class:live={counterpart.availableNow}
				data-testid="thread-counterpart-status"
			>
				{#if counterpart.availableNow}<BrandIcon name="available" size={17} />{/if}
				{counterpart.statusLabel}
			</span>
		{/if}
	</span>
{/snippet}

<div class="thread-head" data-thread-ready={threadReady ? 'true' : undefined}>
	<header class="thread-header">
		<a class="back" href={backHref} aria-label="Back to conversations">
			<BrandIcon name="back" size={22} />
		</a>
		{#if counterpart.profileHref}
			<a class="thread-header__person" href={counterpart.profileHref}>
				<Avatar name={counterpart.name} photoUrl={counterpart.photoUrl} />
				{@render personDetails()}
			</a>
		{:else}
			<div class="thread-header__person">
				<Avatar name={counterpart.name} photoUrl={counterpart.photoUrl} />
				{@render personDetails()}
			</div>
		{/if}
		<div class="thread-safety-details" bind:this={safetyMenuRoot}>
			<button
				type="button"
				class="icon-btn"
				data-testid="thread-safety-toggle"
				aria-label="Conversation safety options"
				aria-expanded={safetyMenuOpen}
				aria-controls={safetyPanelId}
				onclick={(event) => {
					event.stopPropagation();
					safetyMenuOpen = !safetyMenuOpen;
				}}
			>
				<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<circle cx="5" cy="12" r="1.5" fill="currentColor" />
					<circle cx="12" cy="12" r="1.5" fill="currentColor" />
					<circle cx="19" cy="12" r="1.5" fill="currentColor" />
				</svg>
			</button>
			{#if safetyMenuOpen}
				<ThreadSafetyPanel
					panelId={safetyPanelId}
					menuOpen={safetyMenuOpen}
					onStayOpen={() => {
						safetyMenuOpen = true;
					}}
					onClose={() => {
						safetyMenuOpen = false;
						safetyMenuRoot?.querySelector('button')?.focus();
					}}
					{threadId}
					{counterpartUserId}
					{counterpartName}
					onBlocked={() => {
						composerClosed = true;
						blockedByViewer = true;
					}}
				/>
			{/if}
		</div>
	</header>
	{#if connectionNoticeVisible}
		<p class="connection-notice label" role="status" data-testid="thread-connection-notice">
			{connectionPhase === 'polling'
				? "Messages may be delayed — we'll keep checking for new ones."
				: 'Connection lost — retrying…'}
		</p>
	{/if}
</div>

{#if showResponseTimeDisclosure}
	<ResponseTimeDisclosure />
{/if}

<div
	class="thread-body"
	bind:this={threadBodyEl}
	role="log"
	aria-label="Conversation"
	aria-relevant="additions"
	tabindex="-1"
	onscroll={() => {
		if (isNearBottom()) newMessagesBelow = false;
	}}
>
	{#if historyCursor}
		<Button
			type="button"
			variant="ghost"
			disabled={loadingOlder}
			onclick={() => void loadOlderMessages()}
		>
			{loadingOlder ? 'Loading…' : 'Load earlier messages'}
		</Button>
	{/if}
	{#each messages as message (message.id)}
		<MessageBubble {message} {viewerId} />
	{/each}
	{#if messages.length === 0}
		<div class="empty-thread">
			<Avatar name={counterpart.name} photoUrl={counterpart.photoUrl} />
			<p>Start the conversation with {counterpartName}.</p>
		</div>
	{/if}
</div>

{#if newMessagesBelow}
	<div class="new-messages">
		<Button
			type="button"
			variant="secondary"
			onclick={() => {
				newMessagesBelow = false;
				scrollToBottom();
			}}
		>
			New messages
		</Button>
	</div>
{/if}

{#if showPrompts}
	<QuickStartPrompts
		composerText={body}
		onSelect={(nextText) => {
			body = nextText;
		}}
	/>
{/if}

<form
	class="composer"
	onsubmit={(event) => {
		event.preventDefault();
		void sendMessage();
	}}
	onfocusin={() => {
		document.body.dataset.composerFocus = 'true';
	}}
	onfocusout={() => {
		delete document.body.dataset.composerFocus;
	}}
>
	<MessageComposerInput
		id="thread-composer"
		label="Write a message"
		bind:value={body}
		disabled={composerClosed}
		onSubmitShortcut={() => void sendMessage()}
	/>
	{#if !blockedByViewer && statusMessage && statusTone === 'alert'}
		<div class="composer-alert" aria-live="polite">
			<p class="composer-alert__text label" role="alert">{statusMessage}</p>
			<Button
				type="button"
				variant="secondary"
				disabled={sending || composerClosed || !body.trim()}
				onclick={() => void sendMessage()}
			>
				Retry send
			</Button>
		</div>
	{/if}
	<Button type="submit" variant="primary" disabled={sending || composerClosed}>
		{sending ? 'Sending…' : 'Send'}
	</Button>
</form>

{#if blockedByViewer}
	<p class="status label" role="status">
		<a href="/profile#blocked-heading">Review people you have blocked</a>
	</p>
{:else if statusMessage && statusTone === 'status'}
	<p class="status label" role="status">{statusMessage}</p>
{/if}

<style>
	.thread-head {
		padding-bottom: var(--space-md);
		border-bottom: 1px solid var(--color-divider);
	}
	.thread-header {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
	}
	.thread-safety-details {
		position: relative;
		flex-shrink: 0;
	}
	.thread-safety-details :global(.thread-safety) {
		position: absolute;
		top: calc(100% + var(--space-xs));
		right: 0;
		z-index: 2;
		min-width: min(100vw - 2rem, 24rem);
		padding: var(--space-sm) var(--space-md);
		box-shadow: var(--shadow-lift-hover);
	}
	.icon-btn {
		width: 44px;
		height: 44px;
		border: 1px solid var(--color-divider);
		border-radius: 50%;
		background: var(--color-paper);
		color: var(--color-ink);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		flex-shrink: 0;
	}
	.icon-btn:focus-visible {
		outline: 3px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.back {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		color: var(--color-ink);
		border-radius: 50%;
	}
	.back:focus-visible,
	.thread-header__person:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.thread-header__person {
		flex: 1;
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		min-width: 0;
		color: inherit;
		text-decoration: none;
		border-radius: var(--radius-md);
	}
	.thread-header__details {
		display: grid;
		min-width: 0;
	}
	.thread-header__name {
		margin: 0;
		overflow: hidden;
		font-family: var(--font-body-family);
		font-size: 1.0625rem;
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	a.thread-header__person:hover .thread-header__name {
		text-decoration: underline;
	}
	.thread-header__status {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--color-stone);
	}
	.thread-header__status.live {
		color: var(--color-pine);
	}
	.connection-notice {
		margin: var(--space-sm) 0 0;
		padding: var(--space-xs) var(--space-md);
		border-radius: var(--radius-pill);
		background: var(--color-blush);
		color: var(--color-ink);
		text-align: center;
	}
	.thread-body {
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
		min-height: 0;
		flex: 1 1 auto;
		overflow-y: auto;
		padding: var(--space-md);
	}
	.composer {
		display: grid;
		gap: var(--space-md);
		padding-top: var(--space-md);
		border-top: 1px solid var(--color-divider);
	}
	@media (min-width: 768px) {
		.composer :global(button[type='submit']) {
			justify-self: end;
			min-width: 7rem;
		}
	}
	.empty-thread {
		margin: auto;
		text-align: center;
		color: var(--color-stone);
		display: grid;
		justify-items: center;
		gap: var(--space-sm);
	}
	.composer-alert {
		display: grid;
		gap: var(--space-sm);
		padding: var(--space-sm) var(--space-md);
		border-radius: var(--radius-md);
		background: var(--color-blush);
		border: 1px solid var(--color-divider);
	}
	.composer-alert__text {
		margin: 0;
		color: var(--color-ink);
	}
	.new-messages {
		display: flex;
		justify-content: center;
		margin: calc(-1 * var(--space-sm)) 0 var(--space-sm);
	}
	@media (max-width: 767px) {
		/* The tab bar is hidden in a conversation, so the composer owns the bottom edge (M-18). */
		.composer {
			position: sticky;
			bottom: 0;
			z-index: 25;
			padding-bottom: calc(var(--space-sm) + env(safe-area-inset-bottom, 0px));
			background: var(--color-cream);
		}
	}
	.status {
		color: var(--color-stone);
		margin: 0;
	}
</style>
