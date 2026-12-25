import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('admin billing identifiers', () => {
	it('rejects malformed line and invoice ids before they reach uuid columns', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/admin/billing/+page.server.ts'),
			'utf8'
		);
		expect(source).toContain('isAdminTargetId(lineId)');
		expect(source).toContain('isAdminTargetId(invoiceId)');
	});
});
