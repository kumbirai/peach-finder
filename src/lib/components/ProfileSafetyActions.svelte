<script lang="ts">
	import BrandIcon from '$lib/components/BrandIcon.svelte';
	import Disclosure from '$lib/components/Disclosure.svelte';
	import ProfileShareButton from '$lib/components/ProfileShareButton.svelte';

	let {
		shareUrl,
		shareTitle,
		reportHref,
		blockHref
	}: {
		shareUrl: string;
		shareTitle: string;
		reportHref: string;
		blockHref: string;
	} = $props();
</script>

<div class="profile-actions" role="group" aria-label="Profile actions">
	<span data-testid="profile-share-button" data-share-url={shareUrl}>
		<ProfileShareButton url={shareUrl} title={shareTitle} />
	</span>
	<Disclosure summary="Safety actions">
		<div class="safety-links">
			<a class="text-link safety-link" href={reportHref}>
				<BrandIcon name="report" size={17} />Report
			</a>
			<a class="text-link safety-link safety-link--danger" href={blockHref}>
				<BrandIcon name="close" size={17} />Block
			</a>
		</div>
	</Disclosure>
</div>

<style>
	.profile-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--space-sm);
		padding: 0 var(--space-lg) var(--space-md);
	}
	.safety-links {
		display: grid;
		justify-items: start;
		gap: var(--space-xs);
	}
	.safety-link {
		display: inline-flex;
		gap: var(--space-xs);
		align-items: center;
		min-height: 44px;
	}
	.safety-link--danger {
		color: var(--color-error);
	}
	.profile-actions :global(.btn) {
		font-size: 0.875rem;
		padding: 10px 18px;
		min-height: 44px;
	}
</style>
