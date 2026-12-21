import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('provider-session registration helpers', () => {
	it('targets the combobox area picker and hidden areaId field', () => {
		const path = fileURLToPath(new URL('./provider-session.ts', import.meta.url));
		const source = readFileSync(path, 'utf8');
		expect(source).toContain('#areaId[role="combobox"]');
		expect(source).toContain('input[type="hidden"][name="areaId"]');
		expect(source).toContain('selectOnboardingArea');
	});
});
