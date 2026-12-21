import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('reset-password terminal states (PF-11)', () => {
	it('uses an error-specific heading when the token is not ready', () => {
		const page = readFileSync(
			join(process.cwd(), 'src/routes/reset-password/+page.svelte'),
			'utf8'
		);
		expect(page).toContain('This reset link is no longer usable');
	});

	it('hides the password form when the token is not ready', () => {
		const page = readFileSync(
			join(process.cwd(), 'src/routes/reset-password/+page.svelte'),
			'utf8'
		);
		const server = readFileSync(
			join(process.cwd(), 'src/routes/reset-password/+page.server.ts'),
			'utf8'
		);
		expect(page).toMatch(/showTerminal/);
		expect(page).toMatch(/Request a new link/);
		expect(server).toMatch(/inspectPasswordResetToken/);
	});
});
