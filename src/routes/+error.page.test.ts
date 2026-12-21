import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('public error page', () => {
	it('offers sign-in to anonymous visitors and all browsable areas', () => {
		const source = readFileSync(join(process.cwd(), 'src/routes/+error.svelte'), 'utf8');
		expect(source).toContain('{#if signedIn}');
		expect(source).toContain('href="/sign-in"');
		expect(source).toContain('{#each browseAreas as area');
	});
});
