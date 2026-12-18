<script lang="ts">
	import BrandIcon from '$lib/components/BrandIcon.svelte';
	import {
		RESPONSE_TIME_DISCLOSURE_TEST_ID,
		RESPONSE_TIME_DISCLOSURE_THREAD
	} from '$lib/messaging/response-time-disclosure';
</script>

<aside class="response-time-disclosure" role="note" data-testid={RESPONSE_TIME_DISCLOSURE_TEST_ID}>
	<BrandIcon name="duration" size={16} />
	<p class="response-time-disclosure__text">{RESPONSE_TIME_DISCLOSURE_THREAD}</p>
</aside>

<style>
	.response-time-disclosure {
		display: flex;
		gap: var(--space-sm);
		align-items: flex-start;
		background: var(--color-blush);
		color: var(--color-ink);
		border-radius: var(--radius-md);
		padding: var(--space-md);
		margin-bottom: var(--space-md);
	}
	.response-time-disclosure > :global(svg) {
		flex-shrink: 0;
		margin-top: 2px;
	}
	.response-time-disclosure__text {
		margin: 0;
		font-size: 0.875rem;
		line-height: 1.45;
	}
</style>
