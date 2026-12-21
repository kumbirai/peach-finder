import { describe, expect, it } from 'vitest';
import {
	chartAnnotationMarkerColor,
	chartAnnotationMarkerSymbol,
	demandTagOwnership,
	demandTagOwnershipLabel,
	hasEnoughTrendActivity,
	sparklineMarkerX,
	sparklineValueFromTrendLabel
} from './provider-analytics-display';

describe('provider-analytics-display', () => {
	it('maps privacy-floored trend labels to a non-zero sparkline band', () => {
		expect(sparklineValueFromTrendLabel('< 5')).toBe(2);
		expect(sparklineValueFromTrendLabel('12')).toBe(12);
	});

	it('shows a trend only after seven days have privacy-safe activity', () => {
		expect(hasEnoughTrendActivity(Array.from({ length: 30 }, () => ({ value: '< 5' })))).toBe(
			false
		);
		expect(
			hasEnoughTrendActivity([
				...Array.from({ length: 6 }, () => ({ value: '5' })),
				{ value: '< 5' },
				{ value: '12' }
			])
		).toBe(true);
		expect(hasEnoughTrendActivity(Array.from({ length: 6 }, () => ({ value: '8' })))).toBe(false);
	});

	it('TC-ANLY-03a: exposes text ownership labels for demand tags', () => {
		expect(demandTagOwnershipLabel('mine')).toBe('Your tag');
		expect(demandTagOwnershipLabel('missing')).toBe('Not on your profile');
		expect(demandTagOwnershipLabel('offered_untagged')).toMatch(/haven't tagged it/);
	});

	it('B-03: a demanded tag the provider offers but has not tagged is called out', () => {
		expect(demandTagOwnership('t1', true, ['t1'])).toBe('mine');
		expect(demandTagOwnership('t1', false, ['t1'])).toBe('offered_untagged');
		expect(demandTagOwnership('t2', false, ['t1'])).toBe('missing');
	});

	it('TC-ANLY-04a: maps annotation dates onto sparkline positions and symbols', () => {
		const dates = ['2026-09-01', '2026-09-02', '2026-09-03'];
		expect(sparklineMarkerX('2026-09-02', dates, 90)).toBe(45);
		expect(sparklineMarkerX('2026-09-10', dates, 90)).toBeNull();
		expect(chartAnnotationMarkerSymbol('went_available')).toBe('●');
		expect(chartAnnotationMarkerSymbol('featured')).toBe('◆');
		expect(chartAnnotationMarkerColor('went_available')).toBe('var(--color-pine)');
		expect(chartAnnotationMarkerColor('featured')).toBe('var(--color-ink)');
	});
});
