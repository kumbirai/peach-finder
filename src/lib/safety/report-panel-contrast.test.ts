import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('profile report panel contrast', () => {
	it('uses the darker peach on the blush panel so the ghost back link clears 4.5:1', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/provider/[id]/report/+page.svelte'),
			'utf8'
		);
		expect(source).toMatch(/background:\s*var\(--color-blush\)/);
		expect(source).toMatch(
			/\.panel :global\(\.btn-ghost\)\s*\{\s*color:\s*var\(--color-peach-deep-hover\)/
		);
	});
});
