import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('POST /api/dev/reseed-verification', () => {
	it('guards dev helpers and delegates to seedVerification', () => {
		const path = fileURLToPath(new URL('./+server.ts', import.meta.url));
		const source = readFileSync(path, 'utf8');
		expect(source).toContain("process.env.ALLOW_DEV_HELPERS !== '1'");
		expect(source).toContain('seedVerification');
	});
});
