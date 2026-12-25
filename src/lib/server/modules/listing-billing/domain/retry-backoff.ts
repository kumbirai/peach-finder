/** Attempts before a refund request is given up and left for an admin (billing LLD §13.8). */
export const MAX_REFUND_ATTEMPTS = 10;

const BASE_DELAY_MS = 5 * 60_000;
const MAX_DELAY_MS = 24 * 60 * 60_000;

/** Delay before the next attempt after `failedAttempts` failures: 5 min doubling, capped at a day. */
export function retryDelayMs(failedAttempts: number): number {
	if (!Number.isInteger(failedAttempts) || failedAttempts < 1) {
		throw new Error('failedAttempts must be a positive integer');
	}
	return Math.min(BASE_DELAY_MS * 2 ** (failedAttempts - 1), MAX_DELAY_MS);
}
