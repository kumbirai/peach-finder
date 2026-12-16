import type { LogFields } from './logger';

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
