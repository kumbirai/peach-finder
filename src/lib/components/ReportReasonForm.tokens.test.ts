import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('ReportReasonForm reason chips', () => {
	it('uses radio choices and an explicit submit button', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/components/ReportReasonForm.svelte'),
			'utf8'
		);
		expect(source).toContain('data-testid={`report-reason-${option.value}`}');
		expect(source).toContain('type="radio"');
		expect(source).toContain('type="submit"');
	});
});
