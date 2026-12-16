import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Svelte SSR capture attribute: onload/onerror="this.__e=event" */
const SVELTE_SSR_MEDIA_HANDLER = 'this.__e=event';

describe('CSP allows Svelte media capture handlers', () => {
	it('lists the handler hash with unsafe-hashes', () => {
		const hash = 'sha256-' + createHash('sha256').update(SVELTE_SSR_MEDIA_HANDLER).digest('base64');
		const config = readFileSync(join(process.cwd(), 'sveltekit.options.ts'), 'utf8');
		expect(config).toContain("'unsafe-hashes'");
		expect(config).toContain(hash);
	});
});
