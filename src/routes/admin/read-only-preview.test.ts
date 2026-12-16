import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('admin profile previews', () => {
	it('passes readOnly so consumer actions stay off the console', () => {
		for (const file of [
			'src/routes/admin/identity/+page.svelte',
			'src/routes/admin/reports/+page.svelte'
		]) {
			const source = readFileSync(join(process.cwd(), file), 'utf8');
			expect(source).toMatch(/<PublicProfileView\b[^>]*\breadOnly\b/);
		}
	});
});
