import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('ReviewComposeForm rating input', () => {
	it('updates rating state from both change and click on star radios', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/components/ReviewComposeForm.svelte'),
			'utf8'
		);
		expect(source).toMatch(/onchange=\{\(\) => \{\s*rating = value;/);
		expect(source).toMatch(/onclick=\{\(\) => \{\s*rating = value;/);
		expect(source).toMatch(/querySelector<HTMLInputElement>\('input\[name="rating"\]:checked'\)/);
	});
});
