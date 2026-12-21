import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('GET /api/discovery/search meta (PF-01, PF-18)', () => {
	it('exposes proximity counts beside totalCount for discovery supply summaries', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/api/discovery/search/+server.ts'),
			'utf8'
		);
		expect(source).toContain('localMatchCount: result.localMatchCount');
		expect(source).toContain('availableTotalCount: result.availableTotalCount');
		expect(source).toContain('totalCount: result.totalCount');
	});
});
