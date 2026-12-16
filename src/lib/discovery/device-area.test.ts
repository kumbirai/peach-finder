import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasGrantedLocationPermission, requestCurrentAreaSlug } from './device-area';

describe('hasGrantedLocationPermission', () => {
	afterEach(() => vi.unstubAllGlobals());

	it.each(['granted', 'denied', 'prompt'])(
		'checks a %s permission without requesting a position',
		async (state) => {
			const getCurrentPosition = vi.fn();
			vi.stubGlobal('navigator', {
				permissions: { query: vi.fn().mockResolvedValue({ state }) },
				geolocation: { getCurrentPosition }
			});
			expect(await hasGrantedLocationPermission()).toBe(state === 'granted');
			expect(getCurrentPosition).not.toHaveBeenCalled();
		}
	);

	it('allows explicit location use when permission queries are unsupported', async () => {
		vi.stubGlobal('navigator', {});
		expect(await hasGrantedLocationPermission()).toBe(false);
	});
});

describe('requestCurrentAreaSlug', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('returns the coarse area and does not expose the device coordinates', async () => {
		const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
			const body = JSON.parse(String(init?.body)) as { lat: number; lng: number };
			expect(body.lat).toBeCloseTo(-26.1448);
			expect(body.lng).toBeCloseTo(28.0416);
			return new Response(
				JSON.stringify({ data: { areaSlug: 'rosebank', areaName: 'Rosebank' } }),
				{
					status: 200,
					headers: { 'content-type': 'application/json' }
				}
			);
		});
		vi.stubGlobal('fetch', fetchMock);
		vi.stubGlobal('navigator', {
			geolocation: {
				getCurrentPosition: (success: PositionCallback) => {
					success({
						coords: {
							latitude: -26.144812,
							longitude: 28.041634,
							accuracy: 20,
							altitude: null,
							altitudeAccuracy: null,
							heading: null,
							speed: null,
							toJSON() {
								return {};
							}
						},
						timestamp: Date.now(),
						toJSON() {
							return {};
						}
					});
				}
			}
		});

		const result = await requestCurrentAreaSlug();
		expect(result).toEqual({ ok: true, areaSlug: 'rosebank' });
		expect(JSON.stringify(result)).not.toContain('-26.144812');
	});

	it('reports a denial without a manual coordinate fallback', async () => {
		vi.stubGlobal('navigator', {
			geolocation: {
				getCurrentPosition: (_success: PositionCallback, failure: PositionErrorCallback) => {
					failure({
						code: 1,
						message: 'denied',
						PERMISSION_DENIED: 1,
						POSITION_UNAVAILABLE: 2,
						TIMEOUT: 3
					} as GeolocationPositionError);
				}
			}
		});
		expect(await requestCurrentAreaSlug()).toEqual({ ok: false, reason: 'denied' });
	});
});
