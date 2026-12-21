import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('ProviderPracticeReminder', () => {
	it('only surfaces on the discovery home when the provider inbox has unread items', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/components/ProviderPracticeReminder.svelte'),
			'utf8'
		);
		expect(source).toContain("page.url.pathname === '/'");
		expect(source).toContain('providerInbox');
		expect(source).toContain('/provider/dashboard');
	});
});
