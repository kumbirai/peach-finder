const consumerLocale = 'en-ZA';

/**
 * Peach Finder serves South Africa only. Displayed times use the platform zone so the server
 * (which may run in UTC), the worker writing notification copy and the browser all agree (H-04).
 * Server code passes the configured operating timezone when it differs from this default.
 */
export const PLATFORM_TIME_ZONE = 'Africa/Johannesburg';

function toDate(value: string | Date): Date {
	return value instanceof Date ? value : new Date(value);
}

/** Clock time such as "17:05", for availability expiry and conversation timestamps. */
export function formatClockTime(value: string | Date, timeZone = PLATFORM_TIME_ZONE): string {
	return toDate(value).toLocaleTimeString(consumerLocale, {
		hour: '2-digit',
		minute: '2-digit',
		hour12: false,
		timeZone
	});
}

/** Concise clock time in conversations (PF-23). */
export function formatConversationTime(value: string | Date): string {
	return formatClockTime(value);
}

/** Notification list timestamps without seconds (PF-23). */
export function formatNotificationDateTime(value: string | Date): string {
	return toDate(value).toLocaleString(consumerLocale, {
		year: 'numeric',
		month: 'short',
		day: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: PLATFORM_TIME_ZONE
	});
}

/** Formal billing dates keep a full calendar form (PF-23). */
export function formatBillingDate(value: string | Date, timeZone = PLATFORM_TIME_ZONE): string {
	return toDate(value).toLocaleDateString(consumerLocale, {
		year: 'numeric',
		month: 'long',
		day: 'numeric',
		timeZone
	});
}

/** Short calendar date such as "14 Dec", for lists and history rows. */
export function formatShortDate(value: string | Date): string {
	return toDate(value).toLocaleDateString(consumerLocale, {
		month: 'short',
		day: 'numeric',
		timeZone: PLATFORM_TIME_ZONE
	});
}
