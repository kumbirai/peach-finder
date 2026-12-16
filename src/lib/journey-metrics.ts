export type ViewportBand = 'compact' | 'mobile' | 'desktop' | 'unknown';

export function viewportBand(width: number | undefined): ViewportBand {
	if (width === undefined) return 'unknown';
	if (width <= 360) return 'compact';
	if (width < 768) return 'mobile';
	return 'desktop';
}

type JourneyEvent =
	| { event: 'registration_opened' }
	| { event: 'location_resolution'; outcome: 'device' | 'manual' | 'denied' | 'unavailable' };

export function recordJourneyEvent(event: JourneyEvent): void {
	void fetch('/api/analytics/journey', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ ...event, viewport: viewportBand(window.innerWidth) }),
		keepalive: true
	}).catch(() => {});
}
