import { describe, expect, it } from 'vitest';
import { isAllowedWsOrigin } from './origin-policy';

describe('isAllowedWsOrigin', () => {
	it('accepts the exact app origin', () => {
		expect(isAllowedWsOrigin('https://peachfinder.co.za', 'https://peachfinder.co.za')).toBe(true);
	});

	it('treats loopback aliases as one origin during local development', () => {
		const app = 'http://127.0.0.1:5173';
		expect(isAllowedWsOrigin('http://localhost:5173', app)).toBe(true);
		expect(isAllowedWsOrigin('http://[::1]:5173', app)).toBe(true);
		expect(isAllowedWsOrigin('http://localhost:4173', app)).toBe(false);
		expect(isAllowedWsOrigin('https://localhost:5173', app)).toBe(false);
	});

	it('never extends the loopback allowance to a public origin', () => {
		const app = 'https://peachfinder.co.za';
		expect(isAllowedWsOrigin('http://localhost', app)).toBe(false);
		expect(isAllowedWsOrigin('https://evil.example', app)).toBe(false);
		expect(isAllowedWsOrigin('http://localhost:5173', 'http://127.0.0.1:5173')).toBe(true);
	});

	it('rejects missing or malformed origins', () => {
		expect(isAllowedWsOrigin(undefined, 'http://127.0.0.1:5173')).toBe(false);
		expect(isAllowedWsOrigin('not a url', 'http://127.0.0.1:5173')).toBe(false);
		expect(isAllowedWsOrigin('null', 'http://127.0.0.1:5173')).toBe(false);
	});
});
