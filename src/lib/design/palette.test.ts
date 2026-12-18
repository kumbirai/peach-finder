import { describe, expect, it } from 'vitest';
import tokens from '../styles/tokens.generated.json';
import { contrastRatio, isMulberryFocusColor, isMulberryShadow } from './palette';

describe('Peach Fold palette', () => {
	it('keeps brand colours and token sources in sync', () => {
		expect(tokens.colors).toMatchObject({
			peach: '#E7C4C8',
			'peach-deep': '#492739',
			pine: '#45553A',
			cream: '#F8F2E8',
			divider: '#D9D0C1'
		});
		expect(tokens.canonicalFromJson).toEqual(tokens.colors);
	});

	it('maintains readable action, text, availability and error pairings', () => {
		const { colors, extras } = tokens;
		const pairs: readonly [string, string][] = [
			[colors.ink, colors.cream],
			[colors.stone, colors.cream],
			[colors.stone, colors.paper],
			[colors.ink, colors.peach],
			[colors.paper, colors['peach-deep']],
			[colors.paper, extras['color-peach-deep-hover']],
			[colors.pine, colors['availability-surface']],
			[extras['color-error'], colors['error-surface']],
			[colors.paper, extras['color-error']],
			[colors.paper, extras['color-error-hover']]
		];
		for (const [foreground, background] of pairs) {
			expect(
				contrastRatio(foreground, background),
				`${foreground} on ${background}`
			).toBeGreaterThanOrEqual(4.5);
		}
	});

	it('uses Mulberry for focus and elevation', () => {
		expect(isMulberryShadow('0 1px 2px rgba(73, 39, 57, 0.06)')).toBe(true);
		expect(isMulberryShadow('0 8px 16px rgba(0, 0, 0, 0.2)')).toBe(false);
		expect(isMulberryFocusColor('rgb(73, 39, 57)')).toBe(true);
	});
});
