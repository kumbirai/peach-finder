import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hostedCallbackPath } from './callback-path';

const origin = 'http://127.0.0.1:5173';

describe('hosted callback path', () => {
	it('keeps a same-origin absolute callback as a path', () => {
		expect(
			hostedCallbackPath(
				`${origin}/provider/billing/payment-method/complete?return=%2Fprovider%2Fbilling`,
				origin
			)
		).toBe('/provider/billing/payment-method/complete?return=%2Fprovider%2Fbilling');
	});

	it('resolves a relative callback against the app origin', () => {
		expect(hostedCallbackPath('/provider/billing?payment=complete', origin)).toBe(
			'/provider/billing?payment=complete'
		);
	});

	it('rejects a callback on another origin', () => {
		expect(hostedCallbackPath('https://evil.example/provider/billing', origin)).toBeNull();
	});

	it('captures the card with a document form so the button works before hydration', () => {
		const page = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8');
		const server = readFileSync(new URL('./+page.server.ts', import.meta.url), 'utf8');
		expect(page).toContain('method="POST"');
		expect(page).toContain('action="?/complete"');
		expect(page).not.toContain('billing-complete-fake-auth');
		expect(server).toContain('hostedCallbackPath');
		expect(server).toContain("process.env.ALLOW_DEV_HELPERS !== '1'");
	});

	it('shows a recoverable message for incomplete hosted links (PF-07)', () => {
		const page = readFileSync(new URL('./+page.svelte', import.meta.url), 'utf8');
		const server = readFileSync(new URL('./+page.server.ts', import.meta.url), 'utf8');
		expect(server).toContain('invalid: true');
		expect(page).toContain('billing-recovery.svelte');
		const recovery = readFileSync(new URL('../billing-recovery.svelte', import.meta.url), 'utf8');
		expect(recovery).toMatch(/Payment setup interrupted/i);
		expect(recovery).toMatch(/Restart payment setup/);
		expect(page).not.toMatch(/Something went wrong on our side/i);
	});
});
