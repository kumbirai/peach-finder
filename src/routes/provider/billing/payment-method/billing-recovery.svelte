<script lang="ts">
	import Button from '$lib/components/Button.svelte';

	let {
		restartPrimary = true,
		detail = null
	}: {
		/** When true, restarting setup is the primary action (expired hosted session). */
		restartPrimary?: boolean;
		detail?: string | null;
	} = $props();
</script>

<h1 class="headline">Payment setup interrupted</h1>
<p class="body" role="status">
	This secure card link is incomplete or expired. No charge was made.
</p>
{#if detail}
	<p class="body detail" role="status">{detail}</p>
{/if}
<div class="recovery-actions">
	<Button
		variant={restartPrimary ? 'primary' : 'secondary'}
		href="/provider/billing#payment-method-heading"
	>
		Restart payment setup
	</Button>
	<Button variant={restartPrimary ? 'secondary' : 'primary'} href="/provider/billing">
		Back to billing
	</Button>
</div>

<style>
	.recovery-actions {
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
		margin-top: var(--space-md);
	}
	.recovery-actions :global(.btn) {
		width: 100%;
	}
</style>
