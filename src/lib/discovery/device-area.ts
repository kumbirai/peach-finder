export const DEVICE_AREA_HINTS = {
	denied: 'Location access was denied. Choose an area to see therapists nearby.',
	unavailable: 'Location is unavailable in this browser. Choose an area to see therapists nearby.',
	outsideCoverage: 'We could not find a supported area near you. Choose an area to search.'
};

export type DeviceAreaResult =
	{ ok: true; areaSlug: string } | { ok: false; reason: keyof typeof DEVICE_AREA_HINTS };

export async function hasGrantedLocationPermission(): Promise<boolean> {
	try {
		return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted';
	} catch {
		return false;
	}
}

/** Ask for a current fix and resolve it to a gazetteer area. Coordinates are not returned. */
export async function requestCurrentAreaSlug(signal?: AbortSignal): Promise<DeviceAreaResult> {
	if (typeof navigator === 'undefined' || !navigator.geolocation) {
		return { ok: false, reason: 'unavailable' };
	}

	let position: GeolocationPosition;
	try {
		position = await new Promise<GeolocationPosition>((resolve, reject) => {
			navigator.geolocation.getCurrentPosition(resolve, reject, {
				enableHighAccuracy: false,
				timeout: 10_000,
				maximumAge: 0
			});
		});
	} catch (error) {
		const code = (error as GeolocationPositionError | null)?.code;
		return { ok: false, reason: code === 1 ? 'denied' : 'unavailable' };
	}

	if (signal?.aborted) return { ok: false, reason: 'unavailable' };
	try {
		const response = await fetch('/api/discovery/nearest-area', {
			method: 'POST',
			signal: signal ?? null,
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				lat: position.coords.latitude,
				lng: position.coords.longitude
			})
		});
		if (response.status === 404) return { ok: false, reason: 'outsideCoverage' };
		if (!response.ok) return { ok: false, reason: 'unavailable' };
		const json = (await response.json()) as { data?: { areaSlug?: string } };
		const areaSlug = json.data?.areaSlug;
		if (typeof areaSlug !== 'string' || !areaSlug) return { ok: false, reason: 'unavailable' };
		return { ok: true, areaSlug };
	} catch {
		return { ok: false, reason: 'unavailable' };
	}
}
