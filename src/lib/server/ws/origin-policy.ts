const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * WebSocket upgrades must come from the app's own origin. When the app runs on a loopback host
 * (local development), the loopback aliases count as the same origin, so opening the app on
 * `localhost` instead of `127.0.0.1` does not leave messaging stuck reconnecting (L-06).
 */
export function isAllowedWsOrigin(origin: string | undefined, appOrigin: string): boolean {
	if (!origin) return false;
	let request: URL;
	let app: URL;
	try {
		request = new URL(origin);
		app = new URL(appOrigin);
	} catch {
		return false;
	}
	if (request.origin === app.origin) return true;
	return (
		LOOPBACK_HOSTS.has(app.hostname) &&
		LOOPBACK_HOSTS.has(request.hostname) &&
		request.protocol === app.protocol &&
		request.port === app.port
	);
}
