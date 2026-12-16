<script lang="ts">
	import PublicProfileView from '$lib/components/PublicProfileView.svelte';

	let {
		data
	}: {
		data: {
			profile: import('$lib/types/profile').PublicProfile;
			providerProfileId: string;
			shareUrl: string;
			actions: { message: string; review: string; report: string; block: string };
			showMessage: boolean;
			reviewEligibility: { eligible: boolean; reason: string | null } | null;
			og: { title: string; description: string; image: string | null };
			canonical: string;
		};
	} = $props();
</script>

<svelte:head>
	<title>{data.profile.displayName} — Peach Finder</title>
	<meta name="description" content={data.og.description} />
	<meta property="og:title" content={data.og.title} />
	<meta property="og:description" content={data.og.description} />
	<meta property="og:url" content={data.canonical} />
	<meta property="og:type" content="profile" />
	{#if data.og.image}
		<meta property="og:image" content={data.og.image} />
	{/if}
</svelte:head>

<main class="page">
	{#key data.profile.id}
		<PublicProfileView
			profile={data.profile}
			primaryHeading
			shareUrl={data.shareUrl}
			actions={data.actions}
			showMessage={data.showMessage}
			reviewEligibility={data.reviewEligibility}
			messageDraftKey={`pf_message_draft_${data.providerProfileId}`}
		/>
	{/key}
</main>

<style>
	.page {
		max-width: 40rem;
		margin: 0 auto;
		padding-bottom: var(--space-lg);
	}
	@media (max-width: 767px) {
		:global(.app-shell:has([data-testid='profile-sticky-cta']) .site-footer) {
			padding-bottom: calc(7rem + env(safe-area-inset-bottom, 0px));
		}
	}
</style>
