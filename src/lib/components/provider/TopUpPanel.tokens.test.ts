import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('TopUpPanel rail switching', () => {
	it('lets the provider leave EFT instructions and choose another rail', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/components/provider/TopUpPanel.svelte'),
			'utf8'
		);
		expect(source).toContain('Choose another way');
		expect(source).toContain('choosingAnotherRail');
		expect(source).toMatch(/showingEft = \$derived\(choosingAnotherRail \? null/);
	});
});
