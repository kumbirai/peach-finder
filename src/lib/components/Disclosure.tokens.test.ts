import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Disclosure', () => {
	it('leaves the open state to the native details element', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/components/Disclosure.svelte'),
			'utf8'
		);
		expect(source).toMatch(/<details class="disclosure"[^>]*>/);
		expect(source).not.toMatch(/<details[^>]*bind:open/);
		expect(source).toContain('<summary');
	});
});
