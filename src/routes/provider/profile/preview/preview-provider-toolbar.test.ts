import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('provider profile preview layout (PF-12)', () => {
	it('labels provider-only availability separately from the visitor preview', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/provider/profile/preview/+page.svelte'),
			'utf8'
		);
		expect(source).toContain('Provider controls');
		expect(source).toContain('provider-controls');
		expect(source).toContain('id="preview-audience-heading"');
		expect(source).toContain('class="audience-hint body"');
	});
});
