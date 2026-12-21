import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('sign-in page load', () => {
	it('redirects authenticated visitors before rendering the auth form', () => {
		const source = readFileSync(join(process.cwd(), 'src/routes/sign-in/+page.server.ts'), 'utf8');
		expect(source).toContain("locals.auth.role !== 'anonymous'");
		expect(source).toMatch(/redirect\(303,\s*returnTo\)/);
	});
});
