import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('sign-in Apple OAuth affordance', () => {
	it('shows Continue with Apple when Apple OAuth is configured', () => {
		const page = readFileSync(join(process.cwd(), 'src/routes/sign-in/+page.svelte'), 'utf8');
		const server = readFileSync(join(process.cwd(), 'src/routes/sign-in/+page.server.ts'), 'utf8');
		expect(page).toContain('data.appleOAuth');
		expect(page).toContain('/api/identity/oauth/apple/start');
		expect(server).toContain('isAppleOAuthConfigured');
	});
});
