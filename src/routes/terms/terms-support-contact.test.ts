import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORT_EMAIL } from '$lib/seo/site';

describe('terms of service support contact', () => {
	it('surfaces the registered support email', () => {
		const source = readFileSync(join(process.cwd(), 'src/routes/terms/+page.svelte'), 'utf8');
		expect(source).toContain('SUPPORT_EMAIL');
		expect(source).toContain('data-testid="terms-support-email"');
		expect(SUPPORT_EMAIL).toBe('support@peach-finder.com');
	});
});