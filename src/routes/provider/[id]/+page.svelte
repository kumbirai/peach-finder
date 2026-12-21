<script lang="ts">
	import JsonLd from '$lib/components/JsonLd.svelte';
	import PublicProfileView from '$lib/components/PublicProfileView.svelte';
	import { buildProviderProfilePageJsonLd } from '$lib/seo/json-ld';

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
			viewerIsAnonymous: boolean;
			og: { title: string; description: string };
			canonical: string;
			structuredData: import('$lib/seo/json-ld').ProviderProfileJsonLdInput;
		};
	} = $props();

	const profileSchema = $derived(buildProviderProfilePageJsonLd(data.structuredData));
</script>

<svelte:head>
	<title>{data.profile.displayName} — Peach Finder</title>
	<meta name="description" content={data.og.description} />
	<link rel="canonical" href={data.canonical} />
	<meta property="og:title" content={data.og.title} />
	<meta property="og:description" content={data.og.description} />
	<meta property="og:url" content={data.canonical} />
	<meta property="og:type" content="profile" />
	<meta name="twitter:title" content={data.og.title} />
	<meta name="twitter:description" content={data.og.description} />
</svelte:head>

<JsonLd schema={profileSchema} />

<main class="page">
	{#key data.profile.id}
		<PublicProfileView
			profile={data.profile}
			primaryHeading
			shareUrl={data.shareUrl}
			actions={data.actions}
			showMessage={data.showMessage}
			reviewEligibility={data.reviewEligibility}
			viewerIsAnonymous={data.viewerIsAnonymous}
			messageDraftKey={`pf_message_draft_${data.providerProfileId}`}
		/>
	{/key}
</main>

<style>
	.page {
		max-width: 72rem;
		margin: 0 auto;
		padding-bottom: var(--space-lg);
	}
	@media (max-width: 767px) {
		:global(.app-shell:has([data-testid='profile-sticky-cta']) .site-footer) {
			padding-bottom: calc(7rem + env(safe-area-inset-bottom, 0px));
		}
	}
</style>
