import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Input field error', () => {
	it('announces the error as an alert', () => {
		const source = readFileSync(join(process.cwd(), 'src/lib/components/Input.svelte'), 'utf8');
		expect(source).toContain('role="alert"');
		expect(source).toContain('id={`${id}-error`}');
	});
});
