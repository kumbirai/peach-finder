import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('profile edit hydration gate', () => {
	it('marks the edit form ready only after the page has mounted', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/provider/profile/edit/+page.svelte'),
			'utf8'
		);
		expect(source).toMatch(/onMount\(\(\) => \{\s*formReady = true;/);
		expect(source).toContain("data-form-ready={formReady ? 'true' : undefined}");
	});
});
