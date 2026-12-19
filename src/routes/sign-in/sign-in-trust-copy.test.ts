import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('sign-in trust copy (PF-01)', () => {
	it('does not imply every therapist is verified', () => {
		const source = readFileSync(join(process.cwd(), 'src/routes/sign-in/+page.svelte'), 'utf8');
		expect(source).toMatch(/Find and message independent massage therapists near you/);
		expect(source).not.toMatch(/Message verified massage therapists/);
		expect(source).toMatch(/Safety information/);
	});
});