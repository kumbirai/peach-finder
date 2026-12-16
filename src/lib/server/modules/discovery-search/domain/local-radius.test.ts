import { describe, expect, it } from 'vitest';
import { isOutsideLocalRadius, LOCAL_PROXIMITY_RADIUS_KM } from './local-radius';

describe('local proximity radius', () => {
	it('keeps a Sandton-scale distance inside the local group', () => {
		expect(LOCAL_PROXIMITY_RADIUS_KM).toBe(25);
		expect(isOutsideLocalRadius(4.4)).toBe(false);
		expect(isOutsideLocalRadius(25)).toBe(false);
	});

	it('marks other cities as outside the local group', () => {
		expect(isOutsideLocalRadius(25.1)).toBe(true);
		expect(isOutsideLocalRadius(506)).toBe(true);
		expect(isOutsideLocalRadius(null)).toBe(false);
	});
});
