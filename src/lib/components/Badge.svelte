<script lang="ts">
	import { tick } from 'svelte';
	import BrandIcon from '$lib/components/BrandIcon.svelte';
	import {
		BADGE_EXPLANATIONS,
		BADGE_LABELS,
		SAFETY_PAGE_PATH,
		isTrustBadgeKind
	} from '$lib/trust-badges';

	let {
		kind = 'verified',
		label,
		plain = false
	}: {
		kind?: 'verified' | 'available' | 'active-week';
		label?: string;
		/** Plain text, for admin previews where a public safety link would be a dead control. */
		plain?: boolean;
	} = $props();

	let expanded = $state(false);
	const tipId = $props.id();

	const text = $derived(
		label ??
			(isTrustBadgeKind(kind)
				? BADGE_LABELS[kind]
				: kind === 'available'
					? 'Available now'
					: 'Identity verified')
	);
	const explanation = $derived(isTrustBadgeKind(kind) ? BADGE_EXPLANATIONS[kind] : null);
	const interactive = $derived(isTrustBadgeKind(kind) && !plain);

	let trigger = $state<HTMLButtonElement>();
	let explanationElement = $state<HTMLSpanElement>();
	let explanationShift = $state(0);

	function positionExplanation() {
		if (!expanded || !trigger || !explanationElement) return;
		const gutter = 16;
		const triggerLeft = trigger.getBoundingClientRect().left;
		const rightmostLeft =
			document.documentElement.clientWidth - gutter - explanationElement.offsetWidth;
		explanationShift = Math.max(gutter, Math.min(triggerLeft, rightmostLeft)) - triggerLeft;
	}

	async function toggle(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
		expanded = !expanded;
		if (expanded) {
			event.currentTarget.focus({ preventScroll: true });
			await tick();
			positionExplanation();
		}
	}

	function closeOnLeave(event: FocusEvent & { currentTarget: HTMLSpanElement }) {
		if (
			!(event.relatedTarget instanceof Node) ||
			!event.currentTarget.contains(event.relatedTarget)
		) {
			expanded = false;
		}
	}

	function closeOnEscape(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !expanded) return;
		event.stopPropagation();
		expanded = false;
		trigger?.focus();
	}
</script>

<svelte:window onresize={expanded ? positionExplanation : undefined} />

{#snippet glyph()}
	{#if kind === 'verified'}
		<BrandIcon name="verified" size={16} />
	{:else if kind === 'active-week'}
		<BrandIcon name="duration" size={16} />
	{:else}
		<span class="dot" aria-hidden="true"></span>
	{/if}
{/snippet}

{#if interactive}
	<span class="badge-wrap" role="group" onfocusout={closeOnLeave}>
		<button
			type="button"
			class="badge badge-{kind} badge-interactive"
			data-component="badge"
			data-kind={kind}
			data-testid="trust-badge-{kind}"
			data-expanded={expanded ? 'true' : undefined}
			aria-controls={tipId}
			aria-expanded={expanded}
			bind:this={trigger}
			onclick={toggle}
			onkeydown={closeOnEscape}
		>
			{@render glyph()}
			<span class="text">{text}</span>
		</button>
		<span
			id={tipId}
			class="explanation"
			hidden={!expanded}
			bind:this={explanationElement}
			style:--explanation-shift={`${explanationShift}px`}
		>
			{explanation}
			<a class="learn-more" href={SAFETY_PAGE_PATH} onkeydown={closeOnEscape}>Learn more</a>
		</span>
	</span>
{:else}
	<span
		class="badge badge-{kind}"
		data-component="badge"
		data-kind={kind}
		data-testid={isTrustBadgeKind(kind) ? `trust-badge-${kind}` : undefined}
	>
		{@render glyph()}
		<span class="text">{text}</span>
	</span>
{/if}

<style>
	.badge {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		background: var(--color-blush);
		font-family: var(--font-label-family);
		font-size: var(--font-label-size);
		font-weight: var(--font-label-weight);
		letter-spacing: var(--font-label-letter-spacing);
		border-radius: var(--radius-pill);
		padding: 4px 10px;
		position: relative;
	}
	.badge-wrap {
		position: relative;
		display: inline-flex;
		min-width: 0;
	}
	.badge-interactive {
		border: none;
		text-decoration: none;
		min-height: 44px;
		max-inline-size: 100%;
		padding-inline: 12px;
		cursor: pointer;
	}
	.learn-more {
		display: flex;
		align-items: center;
		inline-size: fit-content;
		min-block-size: 44px;
		color: var(--color-peach-deep);
		font-weight: 600;
	}
	.badge-interactive:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	/* One badge, two tones: verification is filled, activity is outlined (M-01). */
	.badge-verified {
		background: var(--color-ink);
		color: var(--color-paper);
	}
	.badge-active-week {
		background: transparent;
		color: var(--color-stone);
		box-shadow: inset 0 0 0 1px var(--color-stone);
	}
	.badge-available {
		color: var(--color-pine);
		background: var(--color-availability-surface);
	}
	.dot {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: currentColor;
	}
	.explanation {
		display: block;
		position: absolute;
		left: var(--explanation-shift);
		top: calc(100% + 4px);
		z-index: 2;
		inline-size: min(18rem, calc(100vw - 2 * var(--space-md)));
		padding: 10px 12px;
		border-radius: var(--radius-md);
		background: var(--color-paper);
		color: var(--color-ink);
		box-shadow: var(--shadow-lift-hover);
		font-family: var(--font-body-family);
		font-size: 0.8125rem;
		font-weight: 400;
		letter-spacing: normal;
		line-height: 1.4;
		white-space: normal;
	}
	.explanation[hidden] {
		display: none;
	}
	@media (prefers-reduced-motion: no-preference) {
		.explanation {
			animation: badge-tip-in 120ms ease-out;
		}
	}
	@keyframes badge-tip-in {
		from {
			opacity: 0;
			transform: translateY(-4px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}
</style>
