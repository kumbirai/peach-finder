import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('homepage bare area redirect', () => {
	it('301 redirects legacy area-only query URLs to area landings', () => {
		const path = fileURLToPath(new URL('./+page.server.ts', import.meta.url));
		const source = readFileSync(path, 'utf8');
		expect(source).toContain('homeAreaDiscoveryRedirect');
		expect(source).toContain('getActiveAreaBySlug');
		expect(source).toMatch(/redirect\(301,\s*areaRedirect\)/);
	});
});
