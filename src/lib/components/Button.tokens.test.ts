import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Button test hook', () => {
	it('forwards an optional testId onto the rendered control', () => {
		const source = readFileSync(join(process.cwd(), 'src/lib/components/Button.svelte'), 'utf8');
		expect(source).toMatch(/testId\?: string/);
		expect(source).toMatch(/data-testid=\{testId\}/);
	});

	it('blocks activation of a disabled or loading link and takes it out of the tab order', () => {
		const source = readFileSync(join(process.cwd(), 'src/lib/components/Button.svelte'), 'utf8');
		const anchors = source.match(/<a\b[\s\S]*?>/g) ?? [];
		expect(anchors).toHaveLength(2);
		for (const anchor of anchors) {
			expect(anchor).toContain('onclick={guardLink}');
			expect(anchor).toContain('tabindex={unavailable ? -1 : undefined}');
			expect(anchor).toContain('aria-disabled={unavailable}');
		}
		expect(source).toMatch(
			/function guardLink\(event: MouseEvent\) \{\s*if \(unavailable\) \{\s*event\.preventDefault\(\);/
		);
	});

	it('stops the loading spinner under reduced motion', () => {
		const source = readFileSync(join(process.cwd(), 'src/lib/components/Button.svelte'), 'utf8');
		expect(source).toMatch(
			/prefers-reduced-motion: reduce\)\s*\{\s*\.spinner\s*\{\s*animation: none;/
		);
	});
});
