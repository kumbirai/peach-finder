import { describe, expect, it } from 'vitest';
import { formatDiscoveryDistanceLabel, formatDistanceKm } from './format-distance';

describe('format-distance', () => {
	it('formatDistanceKm rounds sub-kilometre distances', () => {
		expect(formatDistanceKm(0.4)).toBe('400 m');
	});

	it('formatDiscoveryDistanceLabel uses area wording for same-area matches', () => {
		expect(formatDiscoveryDistanceLabel('Rosebank', 0)).toBe('Rosebank · In your selected area');
		expect(formatDiscoveryDistanceLabel('Rosebank', 0.02)).toBe('Rosebank · In your selected area');
	});

	it('formatDiscoveryDistanceLabel marks farther distances as approximate', () => {
		expect(formatDiscoveryDistanceLabel('Sandton', 2.4)).toBe('Sandton · approx. 2.4 km away');
	});
});
