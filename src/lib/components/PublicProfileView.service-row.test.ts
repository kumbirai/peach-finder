import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('PublicProfileView service rows', () => {
	it('uses visible service text as the link accessible name', () => {
		const path = fileURLToPath(new URL('./PublicProfileView.svelte', import.meta.url));
		const source = readFileSync(path, 'utf8');
		expect(source).toMatch(
			/class="service-row service-row--link"[^>]*>\s*<span class="service-row__content">/
		);
		expect(source).not.toMatch(/class="service-row service-row--link"[^>]*aria-label=/);
	});
});