import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('SiteFooter variants', () => {
	it('hides browse areas unless the footer is full width', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/components/SiteFooter.svelte'),
			'utf8'
		);
		expect(source).toContain("variant === 'full'");
		expect(source).toContain('data-footer-variant');
	});

	it('links to the contact form instead of exposing a mailto address', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/components/SiteFooter.svelte'),
			'utf8'
		);
		expect(source).toContain('CONTACT_PAGE_PATH');
		expect(source).toContain('data-testid="footer-contact-link"');
		expect(source).not.toContain('mailto:');
	});
});
