import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('forgot-password validation (PF-09)', () => {
	it('wires server email issues to the input and blocks empty submit client-side', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/forgot-password/+page.svelte'),
			'utf8'
		);
		expect(source).toMatch(/error=\{issueFor\('email'\)\}/);
		expect(source).toMatch(/required/);
		expect(source).toMatch(/enhanceWhileSubmitting/);
	});
});
