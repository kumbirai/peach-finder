<script lang="ts">
	import { jsonLdScriptHtml } from '$lib/seo/json-ld-script';

	let { schema }: { schema: Record<string, unknown> | Record<string, unknown>[] } = $props();

	const headHtml = $derived(jsonLdScriptHtml(schema));
</script>

<svelte:head>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- JSON is serialized and escapes script-breaking characters. -->
	{@html headHtml}
</svelte:head>
