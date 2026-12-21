/** Safe JSON-LD script inner HTML for {@html} injection in `<svelte:head>`. */
export function serializeJsonLd(
	schema: Record<string, unknown> | Record<string, unknown>[]
): string {
	return JSON.stringify(schema).replace(/</g, '\\u003c');
}

/** Full script element for SSR head injection (Svelte does not interpolate inside `<script>` bodies). */
export function jsonLdScriptHtml(
	schema: Record<string, unknown> | Record<string, unknown>[]
): string {
	return `<script type="application/ld+json">${serializeJsonLd(schema)}</script>`;
}
