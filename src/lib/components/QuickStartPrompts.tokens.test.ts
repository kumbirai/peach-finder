import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('QuickStartPrompts (PF-06)', () => {
	it('exposes a more-prompts control before expanding the list', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/components/QuickStartPrompts.svelte'),
			'utf8'
		);
		expect(source).toMatch(/quick-start-more-prompts/);
		expect(source).toMatch(/More prompts/);
	});
});
