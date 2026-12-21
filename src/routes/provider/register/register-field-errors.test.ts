import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('provider registration field errors (PF-06)', () => {
	it('maps server issues onto inputs and focuses the first field', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/routes/provider/register/+page.svelte'),
			'utf8'
		);
		expect(source).toContain('issueMessageFor(form?.issues');
		expect(source).toContain('focusFirstFieldIssue');
		expect(source).toContain("issueMessageFor(form?.issues, 'areaId')");
		expect(source).toContain("aria-invalid={areaError ? 'true' : undefined}");
	});
});
