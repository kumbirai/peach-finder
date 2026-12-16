import type { LogFields } from './logger';

/** HTTP status SvelteKit reports for a caught request error. Unknown throws are 500. */
export function caughtHttpStatus(
	kind: 'app' | 'framework' | 'validation' | 'unknown',
	error: unknown
): number {
	if (kind === 'unknown') return 500;
	if (
		typeof error === 'object' &&
		error !== null &&
		'status' in error &&
		typeof error.status === 'number'
	) {
		return error.status;
	}
	return 500;
}

/** Log fields for an unexpected server error. SvelteKit only exposes "Internal Error" as the message. */
export function serverErrorLogFields(error: unknown): LogFields {
	if (error instanceof Error) {
		return {
			errorName: error.name,
			errorMessage: error.message,
			stack: error.stack ?? null
		};
	}
	return { errorName: typeof error, errorMessage: String(error), stack: null };
}
