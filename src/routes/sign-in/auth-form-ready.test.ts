import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('sign-in form hydration gate', () => {
	it('marks the auth form ready only after the page has mounted', () => {
		const source = readFileSync(join(process.cwd(), 'src/routes/sign-in/+page.svelte'), 'utf8');
		expect(source).toMatch(/onMount\(\(\) => \{\s*authFormReady = true;/);
		expect(source).toContain("data-form-ready={authFormReady ? 'true' : undefined}");
	});
});
