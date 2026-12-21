import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTACT_PAGE_PATH } from '$lib/seo/site';

describe('contact page', () => {
	it('exposes a form with honeypot and no support mailto link', () => {
		const page = readFileSync(join(process.cwd(), 'src/routes/contact/+page.svelte'), 'utf8');
		const server = readFileSync(join(process.cwd(), 'src/routes/contact/+page.server.ts'), 'utf8');
		expect(page).toContain('data-testid="contact-form"');
		expect(page).toContain('name="company"');
		expect(page).not.toContain('mailto:');
		expect(server).toContain('submitSupportContact');
		expect(server).toContain("bucketSpec('support_contact')");
		expect(CONTACT_PAGE_PATH).toBe('/contact');
	});
});
