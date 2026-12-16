import type { UseCaseError } from './result';

const FALLBACK_RETRY_SECONDS = 60;

/** "45 seconds", "1 minute", "12 minutes" — rounded up so the wait is never understated. */
export function formatRetryWait(seconds: number): string {
	const safe = Math.max(1, Math.ceil(seconds));
	if (safe < 60) return `${safe} second${safe === 1 ? '' : 's'}`;
	const minutes = Math.ceil(safe / 60);
	return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

/**
 * Tells the person exactly how long to wait instead of "a moment" (M-23). `alternative` offers a
 * next step that is not rate limited, such as resetting a password.
 */
export function rateLimitMessage(error: UseCaseError, alternative?: string): string {
	const seconds = error.kind === 'rate_limited' ? error.retryAfterSeconds : FALLBACK_RETRY_SECONDS;
	const wait = `Too many attempts. Try again in ${formatRetryWait(seconds)}`;
	return alternative ? `${wait}, or ${alternative}.` : `${wait}.`;
}
