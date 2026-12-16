<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import favicon from '$lib/assets/favicon.svg';
	import Navigation from '$lib/components/Navigation.svelte';
	import SiteFooter from '$lib/components/SiteFooter.svelte';
	import { navigationFor } from '$lib/navigation';
	import '$lib/styles/app.css';

	let { children } = $props();

	const navigation = $derived(navigationFor(page.url.pathname));

	onMount(() => {
		document.documentElement.dataset.appReady = 'true';
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Peach Finder</title>
</svelte:head>

<div class="app-shell">
	{#if navigation.chrome !== 'none'}
		<Navigation config={navigation} />
	{/if}
	<div class="app-content">
		{@render children()}
	</div>
	{#if navigation.chrome !== 'none'}
		<SiteFooter />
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
