<script lang="ts">
	import { enhance } from '$app/forms';
	import Button from '$lib/components/Button.svelte';
	import { formatClockTime } from '$lib/format-datetime';

	let {
		expiresAt,
		formAction = '?/renewAvailability'
	}: {
		/** Expiry of the current availability window; the copy is always built from live state. */
		expiresAt: string;
		formAction?: string;
	} = $props();

	let saving = $state(false);
</script>

<aside class="renewal-banner" aria-live="polite" data-testid="availability-renewal-banner">
	<div class="copy">
		<p class="title label">Your availability ends soon</p>
		<p class="body">
			You stop showing as available at {formatClockTime(expiresAt)}. Still free to see clients?
		</p>
	</div>
	<form
		method="POST"
		action={formAction}
		use:enhance={() => {
			saving = true;
			return async ({ result, update }) => {
				try {
					if (result.type === 'failure') return;
					await update();
				} finally {
					saving = false;
				}
			};
		}}
	>
		<Button variant="primary" type="submit" disabled={saving}>
			<span data-testid="still-available-button">Still available</span>
		</Button>
	</form>
</aside>

<style>
	.renewal-banner {
		display: grid;
		gap: var(--space-md);
		background: var(--color-paper);
		border-radius: var(--radius-lg);
		padding: var(--space-lg);
		box-shadow: var(--shadow-ambient-rest);
		border-left: 4px solid var(--color-peach-deep);
	}
	.copy {
		display: grid;
		gap: var(--space-xs);
	}
	.title {
		margin: 0;
		color: var(--color-peach-deep);
		font-weight: 700;
	}
	.body {
		margin: 0;
		color: var(--color-stone);
	}
</style>
