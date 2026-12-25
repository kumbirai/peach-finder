/**
 * Payment fakes take money from nobody, so they must never run where real providers pay. They are
 * allowed only outside production builds; a production deployment without credentials for a rail
 * simply does not offer that rail.
 */
export function fakePaymentsAllowed(
	env: Record<string, string | undefined> = process.env
): boolean {
	return env.NODE_ENV !== 'production';
}
