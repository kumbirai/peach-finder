import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('vitest integration config', () => {
	it('uses the shared SvelteKit options so module aliases resolve during integration runs', () => {
		const integration = readFileSync(join(process.cwd(), 'vitest.integration.config.ts'), 'utf8');
		const app = readFileSync(join(process.cwd(), 'vite.config.ts'), 'utf8');
		const options = readFileSync(join(process.cwd(), 'sveltekit.options.ts'), 'utf8');
		expect(integration).toContain('peachFinderKitOptions()');
		expect(app).toContain('peachFinderKitOptions()');
		expect(options).toContain("$lib: 'src/lib'");
		expect(integration).toContain("include: ['src/**/*.integration.test.ts']");
	});
});
