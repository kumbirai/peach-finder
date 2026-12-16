import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('provider onboarding hydration gate', () => {
	it('marks the onboarding page ready only after it has mounted', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/provider/onboarding/+page.svelte'),
			'utf8'
		);
		expect(source).toMatch(/onMount\(\(\) => \{\s*formReady = true;/);
		expect(source).toContain("data-form-ready={formReady ? 'true' : undefined}");
		expect(source).toContain('data-testid="language-option-{lang.code}"');
	});
});
