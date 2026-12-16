import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('vite dev watch', () => {
	it('ignores media, logs, and seeding output so a write cannot reload an in-flight form', () => {
		const source = readFileSync(join(process.cwd(), 'vite.config.ts'), 'utf8');
		expect(source).toContain('/.media-local/');
		expect(source).toContain('/logs/');
		expect(source).toContain('/seeding/.out/');
	});
});
