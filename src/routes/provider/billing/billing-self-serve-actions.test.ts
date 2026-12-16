import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('provider billing self-serve form actions', () => {
	it('wires cancel renewal and featuring actions to HTML forms', () => {
		const server = readFileSync(
			join(process.cwd(), 'src/routes/provider/billing/+page.server.ts'),
			'utf8'
		);
		const page = readFileSync(
			join(process.cwd(), 'src/routes/provider/billing/+page.svelte'),
			'utf8'
		);
		expect(server).toContain('cancelListingRenewal:');
		expect(server).toContain('purchaseFeaturing:');
		expect(server).toContain('cancelFeaturingRenewal:');
		expect(page).toContain('action="?/cancelListingRenewal"');
		expect(page).toContain('action="?/purchaseFeaturing"');
		expect(page).toContain('action="?/cancelFeaturingRenewal"');
	});
});
