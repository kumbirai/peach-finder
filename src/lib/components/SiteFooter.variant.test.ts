import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('SiteFooter variants', () => {
	it('hides browse areas unless the footer is full width', () => {
		const source = readFileSync(join(process.cwd(), 'src/lib/components/SiteFooter.svelte'), 'utf8');
		expect(source).toContain("variant === 'full'");
		expect(source).toContain('data-footer-variant');
	});

	it('links to the registered support inbox', () => {
		const source = readFileSync(join(process.cwd(), 'src/lib/components/SiteFooter.svelte'), 'utf8');
		expect(source).toContain('SUPPORT_EMAIL');
		expect(source).toContain('data-testid="footer-support-email"');
	});
});