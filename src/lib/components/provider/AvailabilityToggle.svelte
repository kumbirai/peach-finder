<script lang="ts">
	import { onDestroy } from 'svelte';
	import { enhance } from '$app/forms';
	import { formatExpiryCountdown } from '$lib/active-this-week-transparency';
	import { remainingSeconds } from '$lib/availability-expiry-countdown';
	import { formatClockTime } from '$lib/format-datetime';
	import { settleAvailabilityToggle } from './settle-availability-toggle';

	export type AvailabilityUiState = {
		state: 'not_available' | 'available' | 'expiry_warned';
		setAt: string | null;
		expiresAt: string | null;
		expiresInSeconds: number | null;
	};

	let {
		availability,
		variant = 'hero',
		renewalDue = false,
		formAction = '?/toggleAvailability'
	}: {
		availability: Pick<AvailabilityUiState, 'state' | 'expiresAt' | 'expiresInSeconds'>;
		variant?: 'hero' | 'compact';
		renewalDue?: boolean;
		formAction?: string;
	} = $props();

	let saving = $state(false);
	let confirmation = $state(false);
	let confirmationTimer: ReturnType<typeof setTimeout> | undefined;
	let errorMessage = $state<string | null>(null);
	let userOverride = $state<boolean | null>(null);
	let nowMs = $state(Date.now());
	let tickTimer: ReturnType<typeof setInterval> | undefined;

	const expiresAtMs = $derived(
		availability.expiresAt ? new Date(availability.expiresAt).getTime() : null
	);
	const lapsed = $derived(expiresAtMs !== null && nowMs >= expiresAtMs);
	const serverLive = $derived(availability.state !== 'not_available' && !lapsed);
	const warned = $derived((renewalDue || availability.state === 'expiry_warned') && !lapsed);
	const live = $derived(userOverride ?? serverLive);
	const expiresAtLabel = $derived(
		!userOverride && serverLive && availability.expiresAt
			? formatClockTime(availability.expiresAt)
			: null
	);
	const countdownSeconds = $derived(
		live && !userOverride
			? (remainingSeconds(availability.expiresAt, nowMs) ?? availability.expiresInSeconds ?? null)
			: null
	);
	const countdownLabel = $derived(
		countdownSeconds !== null ? formatExpiryCountdown(countdownSeconds) : null
	);

	$effect(() => {
		if (!live || !availability.expiresAt) {
			if (tickTimer) {
				clearInterval(tickTimer);
				tickTimer = undefined;
			}
			return;
		}

		nowMs = Date.now();
		tickTimer = setInterval(() => {
			nowMs = Date.now();
		}, 30_000);

		return () => {
			if (tickTimer) {
				clearInterval(tickTimer);
				tickTimer = undefined;
			}
		};
	});

	onDestroy(() => {
		if (tickTimer) clearInterval(tickTimer);
		if (confirmationTimer) clearTimeout(confirmationTimer);
	});

	function statusHeadline(isLive: boolean, isWarned: boolean, expiryLabel: string | null): string {
		if (!isLive) return "You're away";
		if (isWarned && expiryLabel) return `Available until ${expiryLabel}`;
		return "You're available now";
	}

	function statusCopy(isLive: boolean, isWarned: boolean, expiryLabel: string | null): string {
		if (!isLive) {
			return 'Your profile stays listed. Go available to appear first for seekers looking right now.';
		}
		if (isWarned && expiryLabel) {
			return 'Still free to see clients? Extend your availability with one tap.';
		}
		if (expiryLabel) {
			return `Shown first to nearby seekers until ${expiryLabel}. We'll remind you before it ends.`;
		}
		return 'Shown first to nearby seekers looking right now.';
	}
</script>

<form
	class="availability-control"
	class:availability-control--hero={variant === 'hero'}
	class:availability-control--compact={variant === 'compact'}
	method="POST"
	action={formAction}
	use:enhance={({ cancel, submitter }) => {
		if (saving) {
			cancel();
			return;
		}

		const renewing = submitter?.getAttribute('formaction')?.endsWith('renewAvailability') ?? false;
		const next = renewing ? live : !live;
		saving = true;
		errorMessage = null;
		userOverride = next;

		return async ({ result, update }) => {
			try {
				const settled = await settleAvailabilityToggle({
					resultType: result.type,
					applyResult: () => update()
				});
				userOverride = settled.override;
				errorMessage = settled.errorMessage;
				if (renewing && !settled.errorMessage) {
					confirmation = true;
					if (confirmationTimer) clearTimeout(confirmationTimer);
					confirmationTimer = setTimeout(() => {
						confirmation = false;
					}, 3000);
				}
			} finally {
				saving = false;
			}
		};
	}}
>
	<div class="copy">
		<p class="status-headline" role="status" id="availability-status-label">
			{#if live}<span class="live-dot" aria-hidden="true"></span>{/if}
			{statusHeadline(live, warned, expiresAtLabel)}
		</p>
		<p class="body status-copy" id="availability-status-copy">
			{statusCopy(live, warned, expiresAtLabel)}
		</p>
		{#if live && countdownLabel}
			<p
				class="expiry-countdown label"
				data-testid="availability-expiry-countdown"
				aria-live="polite"
			>
				{countdownLabel}
			</p>
		{/if}
	</div>
	{#if warned && live}
		<div class="renewal-actions">
			<button
				class="availability-action availability-action--go"
				type="submit"
				formaction="?/renewAvailability"
				aria-busy={saving}
				disabled={saving}
				data-testid="still-available-button"
			>
				{saving ? 'Extending…' : 'Still available'}
			</button>
			<button class="end-link" type="submit" disabled={saving} data-testid="availability-toggle">
				End now
			</button>
		</div>
	{:else}
		<button
			type="submit"
			class="availability-action"
			class:availability-action--go={!live}
			aria-describedby="availability-status-copy"
			aria-busy={saving}
			disabled={saving}
			data-available={live}
			data-testid="availability-toggle"
		>
			{#if saving}<span class="spinner" aria-hidden="true"></span>{/if}
			{saving ? 'Updating…' : live ? 'End availability' : "I'm available now"}
		</button>
	{/if}
	{#if confirmation}<p class="confirmation label" role="status">Availability extended ✓</p>{/if}
	{#if errorMessage}
		<p class="error label" role="alert">{errorMessage}</p>
	{/if}
</form>

<style>
	.availability-control {
		display: grid;
		gap: var(--space-sm);
	}
	.availability-control--hero {
		background: var(--color-paper);
		border-radius: var(--radius-lg);
		padding: var(--space-lg);
		box-shadow: var(--shadow-ambient-rest);
		gap: var(--space-md);
	}
	.copy {
		display: grid;
		gap: var(--space-xs);
		min-width: 0;
	}
	.status-headline {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		margin: 0;
		font-family: var(--font-display-family);
		font-weight: 500;
		font-size: 1.75rem;
		line-height: 1.2;
		color: var(--color-ink);
	}
	.availability-control--compact .status-headline {
		font-size: 1.25rem;
	}
	.status-copy {
		margin: 0;
		color: var(--color-stone);
	}
	.expiry-countdown {
		margin: 0;
		color: var(--color-ink);
		font-weight: 600;
	}
	.live-dot {
		flex: none;
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--color-pine);
		animation: pulse var(--motion-pulse-availability) var(--motion-ease-out-expo) infinite;
	}
	.confirmation {
		margin: 0;
		color: var(--color-pine);
		font-weight: 600;
	}
	.error {
		margin: 0;
		color: var(--color-error);
	}
	.renewal-actions {
		display: grid;
		gap: var(--space-xs);
	}
	.end-link {
		justify-self: center;
		border: 0;
		background: none;
		color: var(--color-ink);
		text-decoration: underline;
		min-height: 44px;
		cursor: pointer;
		font: inherit;
	}
	/* One-thumb control for the provider's primary action (H-03). */
	.availability-action {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-sm);
		width: 100%;
		min-height: 56px;
		padding: 0 var(--space-lg);
		border: 1.5px solid var(--color-ink);
		border-radius: var(--radius-pill);
		background: var(--color-paper);
		color: var(--color-ink);
		font-family: var(--font-body-family);
		font-size: 1.0625rem;
		font-weight: 600;
		cursor: pointer;
		transition:
			background var(--motion-duration-fast) var(--motion-ease-out-expo),
			transform var(--motion-duration-fast) var(--motion-ease-out-expo);
	}
	.availability-action--go {
		border-color: var(--color-peach-deep);
		background: var(--color-peach-deep);
		color: var(--color-paper);
		box-shadow: var(--shadow-ambient-rest);
	}
	.availability-action:active:not(:disabled) {
		transform: scale(0.98);
	}
	.availability-action:disabled {
		cursor: wait;
		opacity: 0.8;
	}
	.availability-action:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 3px;
	}
	.spinner {
		width: 16px;
		height: 16px;
		border: 2px solid currentColor;
		border-right-color: transparent;
		border-radius: 50%;
		animation: spin 800ms linear infinite;
	}
	@media (prefers-reduced-motion: reduce) {
		.availability-action,
		.spinner,
		.live-dot {
			animation: none;
			transition: none;
		}
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes pulse {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.45;
		}
	}
</style>
