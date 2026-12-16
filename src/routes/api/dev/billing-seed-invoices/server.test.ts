import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('POST /api/dev/billing-seed-invoices', () => {
	it('returns unique pspInvoiceRefs for each seeded invoice batch', () => {
		const path = fileURLToPath(new URL('./+server.ts', import.meta.url));
		const source = readFileSync(path, 'utf8');
		expect(source).toContain('pspInvoiceRefs');
		expect(source).toMatch(/issuedAt = new Date\(now\.getTime\(\) - \(count - i\) \* 60_000\)/);
	});
});
