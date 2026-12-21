import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('live stack assertions', () => {
	it('keeps HTTP fixture checks out of global setup so webServer can start on CI', () => {
		const setup = readFileSync(join(process.cwd(), 'testing/playwright/global-setup.ts'), 'utf8');
		expect(setup).toContain('assertPostgresReady');
		expect(setup).not.toContain('/api/discovery/search');

		const asserts = readFileSync(
			join(process.cwd(), 'testing/playwright/live-stack-assert.ts'),
			'utf8'
		);
		expect(asserts).toContain('assertLiveAppHtml');
		expect(asserts).toContain('assertDiscoveryFixtures');

		const smoke = readFileSync(
			join(process.cwd(), 'testing/playwright/00-live-stack-smoke.e2e.ts'),
			'utf8'
		);
		expect(smoke).toContain('assertLiveStackReady');
	});
});
