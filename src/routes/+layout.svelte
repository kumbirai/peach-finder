<script lang="ts">
	import { onMount } from 'svelte';
	import { navigating } from '$app/state';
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
			seo: { origin: string; siteName: string };
			browseAreas: Array<{ slug: string; name: string }>;
		};
	} = $props();

	let showProgress = $state(false);
	$effect(() => {
		if (!navigating.to) {
			showProgress = false;
			return;
		}
		const timer = setTimeout(() => {
			showProgress = true;
		}, 300);
		return () => clearTimeout(timer);
	});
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

{#if showProgress}<div
		class="navigation-progress"
		role="progressbar"
		aria-label="Loading page"
	></div>{/if}
<div class="app-shell">
	{#if navigation.chrome !== 'none'}
		<Navigation config={navigation} />
	{/if}
	<div class="app-content">
		<ProviderPracticeReminder />
		{@render children()}
	</div>
	{#if navigation.chrome !== 'none' && navigation.chrome !== 'focus'}
		<SiteFooter browseAreas={data.browseAreas} variant={navigation.footerVariant} />
	{/if}
</div>

<style>
	.navigation-progress {
		position: fixed;
		z-index: 1000;
		inset: 0 0 auto;
		height: 3px;
		background: var(--color-mulberry);
		animation: navigation-progress 1.2s ease-in-out infinite alternate;
		transform-origin: left;
	}
	@keyframes navigation-progress {
		from {
			transform: scaleX(0.12);
		}
		to {
			transform: scaleX(0.85);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.navigation-progress {
			animation: none;
		}
	}
	.app-shell {
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
	}
	.app-content {
		flex: 1 0 auto;
	}
</style>
