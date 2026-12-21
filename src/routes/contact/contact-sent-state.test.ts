import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('contact sent state (PF-12)', () => {
	it('replaces the form with a confirmation panel and send-another action', () => {
		const source = readFileSync(join(process.cwd(), 'src/routes/contact/+page.svelte'), 'utf8');
		expect(source).toMatch(/data-testid="contact-sent"/);
		expect(source).toMatch(/Send another message/);
		expect(source).toMatch(/Sending…/);
		expect(source).toMatch(/\{#if !sent\}/);
	});
});
