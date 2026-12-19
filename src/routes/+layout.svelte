<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import favicon from '$lib/assets/favicon.svg';
	import Navigation from '$lib/components/Navigation.svelte';
	import SiteFooter from '$lib/components/SiteFooter.svelte';
	import { navigationFor } from '$lib/navigation';
	import JsonLd from '$lib/components/JsonLd.svelte';
	import ProviderPracticeReminder from '$lib/components/ProviderPracticeReminder.svelte';
	import { siteJsonLdGraph } from '$lib/seo/json-ld';
	import { BRAND_SOCIAL_IMAGE_PATH, BRAND_SOCIAL_IMAGE_ALT } from '$lib/seo/site';
	import tokens from '$lib/styles/tokens.generated.json';
	import '$lib/styles/app.css';

	let {
		children,
		data
	}: {
		children: import('svelte').Snippet;
		data: {
			seo: { origin: string; siteName: string; description: string };
			browseAreas: Array<{ slug: string; name: string }>;
		};
	} = $props();

	const navigation = $derived.by(() => {
		const base = navigationFor(page.url.pathname);
		if (page.status >= 400 && base.chrome === 'app') {
			return { ...base, footerVariant: 'compact' as const };
		}
		return base;
	});
	const origin = $derived(data.seo?.origin ?? page.url.origin);
	const profileShareImage = $derived(
		page.route.id === '/provider/[id]' ? page.data.og?.image : null
	);
	const shareImage = $derived(profileShareImage || new URL(BRAND_SOCIAL_IMAGE_PATH, origin).href);

	onMount(() => {
		document.documentElement.dataset.appReady = 'true';
	});
</script>

<svelte:head>
	<link rel="icon" type="image/x-icon" href="/favicon.ico" sizes="16x16 32x32" />
	<link rel="icon" type="image/svg+xml" href={favicon} />
	<link rel="apple-touch-icon" href="/brand/peach-fold/apple-touch-icon.png" />
	<link rel="manifest" href="/manifest.webmanifest" />
	<meta name="theme-color" content={tokens.colors.cream} />
	<meta property="og:site_name" content={data.seo?.siteName ?? 'Peach Finder'} />
	<meta property="og:image" content={shareImage} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:image" content={shareImage} />
	{#if !profileShareImage}
		<meta property="og:image:width" content="1200" />
		<meta property="og:image:height" content="630" />
		<meta property="og:image:alt" content={BRAND_SOCIAL_IMAGE_ALT} />
		<meta name="twitter:image:alt" content={BRAND_SOCIAL_IMAGE_ALT} />
	{/if}
</svelte:head>

<JsonLd schema={siteJsonLdGraph(origin)} />

<div class="app-shell">
	{#if navigation.chrome !== 'none'}
		<Navigation config={navigation} />
	{/if}
	<div class="app-content">
		<ProviderPracticeReminder />
		{@render children()}
	</div>
	{#if navigation.chrome !== 'none'}
		<SiteFooter browseAreas={data.browseAreas} variant={navigation.footerVariant} />
	{/if}
</div>

<style>
	.app-shell {
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
	}
	.app-content {
		flex: 1 0 auto;
	}
</style>
