import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('public error page', () => {
	it('routes anonymous visitors to sign-in before messages', () => {
		const source = readFileSync(join(process.cwd(), 'src/routes/+error.svelte'), 'utf8');
		expect(source).toContain('messagesHref');
		expect(source).toContain('/sign-in?returnTo=%2Fmessages');
		expect(source).toContain('browseAreas');
	});
});