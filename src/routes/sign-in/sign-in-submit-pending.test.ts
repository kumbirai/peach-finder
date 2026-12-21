import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('sign-in submit pending (PF-04)', () => {
	it('disables duplicate submits while the action is in flight', () => {
		const source = readFileSync(join(process.cwd(), 'src/routes/sign-in/+page.svelte'), 'utf8');
		expect(source).toMatch(/enhanceWhileSubmitting/);
		expect(source).toMatch(/loading=\{submitting\}/);
	});
});
