<script lang="ts">
	import {
		PRIVACY_POLICY_LABEL,
		PRIVACY_POLICY_PATH,
		TERMS_OF_SERVICE_LABEL,
		TERMS_OF_SERVICE_PATH
	} from '$lib/legal-documents';
</script>

<span class="label consent-text">
	I accept the
	<a
		class="consent-link"
		href={TERMS_OF_SERVICE_PATH}
		target="_blank"
		rel="noopener noreferrer"
		data-testid="terms-of-service-link"
		aria-label={`${TERMS_OF_SERVICE_LABEL} (opens in new tab)`}
	>
		<span class="consent-link__text">{TERMS_OF_SERVICE_LABEL}</span>
	</a>
	and
	<a
		class="consent-link"
		href={PRIVACY_POLICY_PATH}
		target="_blank"
		rel="noopener noreferrer"
		data-testid="privacy-policy-link"
		aria-label={`${PRIVACY_POLICY_LABEL} (opens in new tab)`}
	>
		<span class="consent-link__text">{PRIVACY_POLICY_LABEL}</span>
	</a>
</span>

<style>
	.consent-text {
		color: var(--color-ink);
	}
	.consent-link {
		color: var(--color-peach-deep);
	}
	.consent-link__text {
		text-decoration: underline;
	}
	.consent-link:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
		border-radius: var(--radius-pill);
	}
</style>
