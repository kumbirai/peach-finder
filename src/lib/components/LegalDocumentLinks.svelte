<script lang="ts">
	import {
		PRIVACY_POLICY_LABEL,
		PRIVACY_POLICY_PATH,
		TERMS_OF_SERVICE_LABEL,
		TERMS_OF_SERVICE_PATH
	} from '$lib/legal-documents';

	/**
	 * `links` sits inside the site footer's navigation; `sentence` is a quiet line on a page such as
	 * provider onboarding. Neither adds a landmark of its own (L-02, L-05).
	 */
	let { variant = 'links' }: { variant?: 'links' | 'sentence' } = $props();
</script>

{#snippet terms()}
	<a class="legal-link" href={TERMS_OF_SERVICE_PATH} data-testid="terms-of-service-link">
		{TERMS_OF_SERVICE_LABEL}
	</a>
{/snippet}
{#snippet privacy()}
	<a class="legal-link" href={PRIVACY_POLICY_PATH} data-testid="privacy-policy-link">
		{PRIVACY_POLICY_LABEL}
	</a>
{/snippet}

{#if variant === 'sentence'}
	<p class="legal-sentence" data-testid="legal-document-links">
		Your listing is covered by our {@render terms()} and {@render privacy()}.
	</p>
{:else}
	{@render terms()}
	{@render privacy()}
{/if}

<style>
	.legal-link {
		font-family: var(--font-label-family);
		font-size: var(--font-label-size);
		font-weight: var(--font-label-weight);
		letter-spacing: var(--font-label-letter-spacing);
		color: var(--color-peach-deep);
		text-decoration: none;
		min-height: 44px;
		display: inline-flex;
		align-items: center;
		padding: 0 var(--space-sm);
	}
	.legal-sentence {
		margin: 0;
		color: var(--color-stone);
		font-size: 0.875rem;
		text-align: center;
	}
	.legal-sentence .legal-link {
		min-height: 0;
		padding: 0;
		font-size: inherit;
	}
	.legal-link:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
		border-radius: var(--radius-pill);
	}
	.legal-link:hover {
		text-decoration: underline;
	}
</style>
