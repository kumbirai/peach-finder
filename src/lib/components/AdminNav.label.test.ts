import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('AdminNav mobile disclosure (PF-10)', () => {
	it('shows one current-section label in the summary', () => {
		const source = readFileSync(join(process.cwd(), 'src/lib/components/AdminNav.svelte'), 'utf8');
		expect(source).toMatch(/summary-current/);
		expect(source).not.toMatch(/Admin sections/);
		expect(source).toMatch(/aria-label="Admin section, \{current\}"/);
	});
});
