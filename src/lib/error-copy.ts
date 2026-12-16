export type ErrorCopy = { title: string; body: string };

/** SvelteKit's generic messages, which read as debug output rather than guidance (L-03). */
const FRAMEWORK_DEFAULTS = new Set(['Not Found', 'Internal Error', 'Forbidden', 'Unauthorized']);

/** Plain-language copy for an error page, by status; a specific domain message is kept as detail. */
export function errorCopy(status: number, message: string | undefined): ErrorCopy {
	const detail = message && !FRAMEWORK_DEFAULTS.has(message) ? `${message}. ` : '';
	if (status === 404) {
		return {
			title: "We can't find that page",
			body: `${detail}The link may be out of date, or the page may have moved.`
		};
	}
	if (status === 401) {
		return { title: 'Please sign in', body: `${detail}Sign in to continue where you left off.` };
	}
	if (status === 403) {
		return {
			title: "You don't have access to this page",
			body: `${detail}If you think this is a mistake, try signing in with another account.`
		};
	}
	if (status === 429) {
		return {
			title: 'Too many requests',
			body: 'Please wait a minute and try again.'
		};
	}
	return {
		title: 'Something went wrong on our side',
		body: 'Please try again in a moment. If it keeps happening, let us know.'
	};
}
