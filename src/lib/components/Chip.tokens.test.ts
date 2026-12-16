import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Chip selection tokens', () => {
	it('applies chip-selected from the selected prop on both link and button chips', () => {
		const source = readFileSync(join(process.cwd(), 'src/lib/components/Chip.svelte'), 'utf8');
		expect(source).toMatch(/<a[\s\S]*?class="chip"[\s\S]*?class:chip-selected=\{selected\}/);
		expect(source).toMatch(/<button[\s\S]*?class="chip"[\s\S]*?class:chip-selected=\{selected\}/);
		expect(source).not.toMatch(/class="chip chip-selected"/);
	});
});
