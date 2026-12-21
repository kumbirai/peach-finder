import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('forgot-password recovery context (PF-04)', () => {
	it('preserves returnTo through the form and back link', () => {
		const page = readFileSync(
			join(process.cwd(), 'src/routes/forgot-password/+page.svelte'),
			'utf8'
		);
		const server = readFileSync(
			join(process.cwd(), 'src/routes/forgot-password/+page.server.ts'),
			'utf8'
		);
		expect(page).toMatch(/name="returnTo"/);
		expect(page).toMatch(/flow=sign-in&\$\{data\.recoveryQuery\}/);
		expect(server).toMatch(/parsePasswordRecoveryContext/);
		expect(server).toMatch(/requestPasswordReset\(db, email, now,/);
	});
});
