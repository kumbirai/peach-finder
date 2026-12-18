import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORT_EMAIL } from '$lib/seo/site';

describe('privacy policy support contact', () => {
	it('surfaces the registered support email', () => {
		const source = readFileSync(join(process.cwd(), 'src/routes/privacy/+page.svelte'), 'utf8');
		expect(source).toContain('SUPPORT_EMAIL');
		expect(source).toContain('data-testid="privacy-support-email"');
		expect(SUPPORT_EMAIL).toBe('support@peach-finder.com');
	});
});