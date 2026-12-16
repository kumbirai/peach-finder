import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('compose form hydration gate', () => {
	it('marks the composer ready only after the page has mounted', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/messages/compose/[providerId]/+page.svelte'),
			'utf8'
		);
		expect(source).toMatch(/onMount\(\(\) => \{\s*composerReady = true;/);
		expect(source).toContain("data-composer-ready={composerReady ? 'true' : undefined}");
	});
});
