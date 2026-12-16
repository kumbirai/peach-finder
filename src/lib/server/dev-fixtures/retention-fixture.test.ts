import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('retention fixture media root', () => {
	it('stores identity docs on the server media root', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/server/dev-fixtures/retention-fixture.ts'),
			'utf8'
		);
		expect(source).not.toMatch(/MEDIA_LOCAL_ROOT\s*\?\?=/);
		expect(source).not.toMatch(/MEDIA_LOCAL_ROOT\s*=/);
	});
});
