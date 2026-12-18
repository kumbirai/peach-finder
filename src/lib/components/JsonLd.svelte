<script lang="ts">
	import { jsonLdScriptHtml } from '$lib/seo/json-ld-script';

	let { schema }: { schema: Record<string, unknown> | Record<string, unknown>[] } = $props();

	const headHtml = $derived(jsonLdScriptHtml(schema));
</script>

<svelte:head>
	{@html headHtml}
</svelte:head>