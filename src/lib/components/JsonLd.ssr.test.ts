import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('JsonLd SSR', () => {
	it('injects serialized JSON via {@html}, not a raw script body placeholder', () => {
		const source = readFileSync(join(process.cwd(), 'src/lib/components/JsonLd.svelte'), 'utf8');
		expect(source).toContain('jsonLdScriptHtml');
		expect(source).toContain('{@html headHtml}');
		expect(source).not.toMatch(/<script[^>]*>\s*\{payload\}/);
	});
});
