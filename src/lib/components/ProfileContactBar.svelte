<script lang="ts">
	import BrandIcon from '$lib/components/BrandIcon.svelte';
	import Button from '$lib/components/Button.svelte';
	import { messageButtonLabel } from '$lib/contact-actions';

	let {
		messageHref,
		messageDraftKey,
		callHref,
		displayName,
		showMessage = true,
		providerProfileId,
		previewMode = false,
		docked = true,
		floating = false,
		availableNow = false,
		photoUrl = null
	}: {
		messageHref: string;
		messageDraftKey?: string | undefined;
		callHref?: string | undefined;
		displayName: string;
		showMessage?: boolean;
		providerProfileId?: string;
		previewMode?: boolean;
		docked?: boolean;
		floating?: boolean;
		availableNow?: boolean;
		photoUrl?: string | null;
	} = $props();

	let focused = $state(false);
	const active = $derived(!floating || docked || focused);
	const messageLabel = $derived(messageButtonLabel(displayName));

	async function recordTapToCall(): Promise<void> {
		if (previewMode || !providerProfileId) return;
		try {
			await fetch('/api/analytics/tap', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ providerProfileId })
			});
		} catch {
			// fire-and-forget
		}
	}
</script>

<div
	class="sticky-cta"
	class:floating
	inert={!active}
	onfocusin={() => (focused = true)}
	onfocusout={(event) => {
		if (
			!(event.relatedTarget instanceof Node) ||
			!event.currentTarget.contains(event.relatedTarget)
		)
			focused = false;
	}}
	role="group"
	aria-label="Contact actions"
	data-testid={floating ? 'profile-sticky-cta' : 'profile-inline-cta'}
>
	{#if floating}
		<div class="summary">
			{#if photoUrl}<img class="summary__photo" src={photoUrl} alt="" />{/if}
			<span class="summary__identity">
				<strong>{displayName}</strong>{#if availableNow}<span class="summary__status">
						<BrandIcon name="available" size={14} /> Available now
					</span>{/if}
			</span>
		</div>
	{/if}
	{#if showMessage}
		<Button href={messageHref} variant="primary" {messageDraftKey}>
			<span class="contact-label"><BrandIcon name="message" size={18} />{messageLabel}</span>
		</Button>
	{/if}
	{#if callHref}
		<Button
			href={callHref}
			variant="secondary"
			onclick={() => {
				void recordTapToCall();
			}}
		>
			<span class="contact-label"><BrandIcon name="call" size={18} />Call</span>
		</Button>
	{/if}
</div>

<style>
	.contact-label {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-xs);
	}
	.sticky-cta {
		display: flex;
		gap: var(--space-sm);
	}
	.sticky-cta :global(.btn) {
		min-inline-size: 0;
		padding-inline: var(--space-md);
		text-align: center;
		overflow-wrap: anywhere;
	}
	.sticky-cta :global(.btn-primary) {
		flex: 1;
	}
	.sticky-cta :global(.btn:only-child) {
		flex: 1;
	}
	.floating {
		display: none;
	}
	.summary {
		display: none;
	}
	@media (max-width: 767px) {
		.floating {
			position: fixed;
			left: 0;
			right: 0;
			bottom: 0;
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			padding: var(--space-sm) var(--space-md)
				calc(var(--space-sm) + env(safe-area-inset-bottom, 0px));
			background: var(--color-paper);
			box-shadow: var(--shadow-sheet);
			z-index: 31;
		}
		.floating[inert] {
			visibility: hidden;
		}
		.floating .summary {
			display: flex;
			flex-basis: 100%;
			align-items: center;
			gap: var(--space-sm);
			margin: 0;
			color: var(--color-stone);
			font-family: var(--font-label-family);
			font-size: var(--font-label-size);
			font-weight: 600;
		}
		.summary__photo {
			width: 32px;
			height: 32px;
			border-radius: 50%;
			object-fit: cover;
			object-position: center 25%;
		}
		.summary__identity {
			display: grid;
			line-height: 1.15;
		}
		.summary__status {
			display: inline-flex;
			align-items: center;
			gap: 6px;
			color: var(--color-pine);
		}
	}
</style>
