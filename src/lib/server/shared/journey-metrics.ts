import type { Cookies } from '@sveltejs/kit';
import type { ViewportBand } from '../../journey-metrics';
import { log } from './logger';

const MESSAGE_JOURNEY_COOKIE = 'pf_message_started';
const MESSAGE_JOURNEY_SECONDS = 30 * 60;

export function parseViewportBand(value: unknown): ViewportBand {
	return value === 'compact' || value === 'mobile' || value === 'desktop' ? value : 'unknown';
}

export function startMessageJourney(cookies: Cookies, now: Date): void {
	if (cookies.get(MESSAGE_JOURNEY_COOKIE)) return;
	cookies.set(MESSAGE_JOURNEY_COOKIE, String(now.getTime()), {
		path: '/',
		sameSite: 'lax',
		httpOnly: true,
		maxAge: MESSAGE_JOURNEY_SECONDS
	});
}

export function recordFirstMessage(cookies: Cookies, now: Date, viewport: unknown): void {
	const value = cookies.get(MESSAGE_JOURNEY_COOKIE);
	if (!value) return;
	cookies.delete(MESSAGE_JOURNEY_COOKIE, { path: '/' });
	const elapsedMs = now.getTime() - Number(value);
	if (
		!Number.isSafeInteger(elapsedMs) ||
		elapsedMs < 0 ||
		elapsedMs > MESSAGE_JOURNEY_SECONDS * 1000
	)
		return;

	log('info', 'journey metric', {
		event: 'first_message_sent',
		viewport: parseViewportBand(viewport),
		elapsedMs
	});
}
