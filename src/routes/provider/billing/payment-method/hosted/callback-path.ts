/** Same-origin path for the fake hosted-checkout return, or null when the callback is off-origin. */
export function hostedCallbackPath(callback: string, origin: string): string | null {
	let target: URL;
	try {
		target = new URL(callback, origin);
	} catch {
		return null;
	}
	if (target.origin !== origin) return null;
	if (!target.pathname.startsWith('/')) return null;
	return `${target.pathname}${target.search}`;
}
