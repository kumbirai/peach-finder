import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('provider registration hydration gate', () => {
	it('marks the registration form ready only after the page has mounted', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/provider/register/+page.svelte'),
			'utf8'
		);
		expect(source).toMatch(/onMount\(\(\) => \{\s*formReady = true;/);
		expect(source).toContain("data-form-ready={formReady ? 'true' : undefined}");
	});
});
