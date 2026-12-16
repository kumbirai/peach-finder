import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('thread conversation hydration gate', () => {
	it('marks the thread ready only after the conversation has mounted', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/components/ThreadConversation.svelte'),
			'utf8'
		);
		expect(source).toMatch(/onMount\(\(\) => \{\s*threadReady = true;/);
		expect(source).toContain("data-thread-ready={threadReady ? 'true' : undefined}");
	});
});
