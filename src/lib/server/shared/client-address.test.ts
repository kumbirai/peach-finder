import { describe, expect, it } from 'vitest';
import { clientAddressFrom } from './client-address';

describe('clientAddressFrom', () => {
	it('prefers the CDN connecting address', () => {
		expect(clientAddressFrom('203.0.113.8', () => '10.0.0.1')).toBe('203.0.113.8');
	});

	it('reads the socket when no CDN header is present', () => {
		expect(clientAddressFrom(null, () => '10.0.0.4')).toBe('10.0.0.4');
	});

	it('falls back when the socket is already gone', () => {
		expect(
			clientAddressFrom(null, () => {
				throw new Error('Could not determine clientAddress');
			})
		).toBe('127.0.0.1');
	});
});
