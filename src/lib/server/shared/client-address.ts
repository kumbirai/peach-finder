/**
 * Socket address for rate limits and audit. A closed dev connection can throw
 * from `getClientAddress` (Vite); that must not fail the request.
 */
export function clientAddressFrom(forwarded: string | null, readSocket: () => string): string {
	if (forwarded) return forwarded;
	try {
		return readSocket();
	} catch {
		return '127.0.0.1';
	}
}
