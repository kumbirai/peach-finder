import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('provider public page SEO load', () => {
	it('builds canonical URLs from PUBLIC_APP_ORIGIN instead of the request URL', () => {
		const path = fileURLToPath(new URL('./+page.server.ts', import.meta.url));
		const source = readFileSync(path, 'utf8');
		expect(source).toContain('const canonical = new URL(profilePath, origin).href');
		expect(source).toContain('structuredData:');
		expect(source).not.toMatch(/canonical:\s*url\.href/);
	});
});
