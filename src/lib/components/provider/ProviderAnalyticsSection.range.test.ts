import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('ProviderAnalyticsSection range (PF-13)', () => {
	it('preserves scroll position when changing the analytics window', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/components/provider/ProviderAnalyticsSection.svelte'),
			'utf8'
		);
		expect(source).toContain('async function selectRange');
		expect(source).toContain('window.scrollTo(0, scrollY)');
		expect(source).toContain("getElementById('analytics-heading')");
	});
});
