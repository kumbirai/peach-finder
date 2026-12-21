import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SUPPORT_EMAIL } from '$lib/seo/site';

describe('terms of service support contact', () => {
	it('points terms questions to the contact form', () => {
		const source = readFileSync(join(process.cwd(), 'src/routes/terms/+page.svelte'), 'utf8');
		expect(source).toContain('CONTACT_PAGE_PATH');
		expect(source).toContain('data-testid="terms-contact-link"');
		expect(source).not.toContain('mailto:');
		expect(SUPPORT_EMAIL).toBe('support@peach-finder.com');
	});
});
