import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Navigation accessible labels (PF-05)', () => {
	it('keeps unread counts on Messages and the Dashboard label clear', () => {
		const source = readFileSync(
			join(process.cwd(), 'src/lib/components/Navigation.svelte'),
			'utf8'
		);
		expect(source.match(/class="visually-hidden">\{messagesUnreadText\}/g)).toHaveLength(2);
		expect(source).not.toContain('dashboardUnreadText');
		expect(source).toContain('<span>Messages</span>');
		expect(source).toContain('<span>Dashboard</span>');
	});
});
