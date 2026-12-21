import { describe, expect, it } from 'vitest';
import { jsonLdScriptHtml, serializeJsonLd } from './json-ld-script';
import { siteJsonLdGraph } from './json-ld';

describe('jsonLdScriptHtml', () => {
	it('emits valid JSON with @context, not a placeholder token', () => {
		const html = jsonLdScriptHtml(siteJsonLdGraph('https://peach.example'));
		expect(html).toContain('application/ld+json');
		expect(html).toContain('"@context"');
		expect(html).not.toContain('{payload}');
		expect(html.endsWith('</script>')).toBe(true);
	});

	it('escapes < in serialized output', () => {
		const raw = serializeJsonLd({ name: '<script>alert(1)</script>' });
		expect(raw).not.toContain('<script');
		expect(raw).toContain('\\u003c');
	});
});
