import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('PublicProfileView service rows', () => {
	it('makes the message action explicit instead of linking the entire service row', () => {
		const path = fileURLToPath(new URL('./PublicProfileView.svelte', import.meta.url));
		const source = readFileSync(path, 'utf8');
		expect(source).toContain('class="service-question text-link"');
		expect(source).toContain('Ask about this →');
		expect(source).not.toContain('class="service-row service-row--link"');
	});
});
