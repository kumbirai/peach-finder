import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('ThreadListItem accessible name', () => {
	it('uses the card link so the visible name is part of the link, not an article nested inside it', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/components/ThreadListItem.svelte'),
			'utf8'
		);
		expect(source).toMatch(/<Card href="\/messages\/\{threadId\}" testId="thread-list-item">/);
		expect(source).not.toMatch(/<a[\s\S]*<Card>/);
		expect(source).not.toMatch(/aria-labelledby/);
	});
});
