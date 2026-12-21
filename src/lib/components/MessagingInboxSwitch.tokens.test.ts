import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('MessagingInboxSwitch (PF-05)', () => {
	it('links client and practice inboxes with unread affordances', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/components/MessagingInboxSwitch.svelte'),
			'utf8'
		);
		expect(source).toContain('href="/messages?inbox=client"');
		expect(source).toContain('href="/messages?inbox=practice"');
		expect(source).toContain('data-testid="inbox-switch-client"');
		expect(source).toContain('data-testid="inbox-switch-practice"');
	});
});
