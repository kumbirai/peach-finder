import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('vitest integration config', () => {
	it('uses the SvelteKit plugin so module aliases resolve during integration runs', () => {
		const source = readFileSync(join(process.cwd(), 'vitest.integration.config.ts'), 'utf8');
		expect(source).toContain('sveltekit()');
		expect(source).toContain("include: ['src/**/*.integration.test.ts']");
	});
});
