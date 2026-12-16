import { describe, expect, it } from 'vitest';
import { haversineKm, pickNearestArea } from './haversine';

const ROSEBANK = { slug: 'rosebank', centroidLat: -26.1448, centroidLng: 28.0416 };
const SANDTON = { slug: 'sandton', centroidLat: -26.1076, centroidLng: 28.0567 };
const SEA_POINT = { slug: 'sea-point', centroidLat: -33.9169, centroidLng: 18.3876 };

describe('haversineKm', () => {
	it('returns zero for the same point', () => {
		expect(haversineKm(-26.1448, 28.0416, -26.1448, 28.0416)).toBe(0);
	});

	it('puts Sandton a few kilometres from Rosebank and Sea Point far away', () => {
		const sandton = haversineKm(
			ROSEBANK.centroidLat,
			ROSEBANK.centroidLng,
			SANDTON.centroidLat,
			SANDTON.centroidLng
		);
		const seaPoint = haversineKm(
			ROSEBANK.centroidLat,
			ROSEBANK.centroidLng,
			SEA_POINT.centroidLat,
			SEA_POINT.centroidLng
		);
		expect(sandton).toBeGreaterThan(3);
		expect(sandton).toBeLessThan(8);
		expect(seaPoint).toBeGreaterThan(1000);
	});
});

describe('pickNearestArea', () => {
	it('chooses the closest gazetteer area and ignores order', () => {
		expect(pickNearestArea([SEA_POINT, SANDTON, ROSEBANK], -26.145, 28.042)?.slug).toBe('rosebank');
	});

	it('returns null when the gazetteer is empty', () => {
		expect(pickNearestArea([], -26.14, 28.04)).toBeNull();
	});
});
