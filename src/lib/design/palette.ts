import tokens from '../styles/tokens.generated.json';

/** RGB and contrast checks shared by design-token tests and browser assertions. */
type Rgb = { r: number; g: number; b: number };

function parseHex(value: string): Rgb {
	const hex = Number.parseInt(value.slice(1), 16);
	return { r: (hex >> 16) & 255, g: (hex >> 8) & 255, b: hex & 255 };
}

export function parseCssRgb(css: string): Rgb | null {
	const match = css.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
	if (!match) return /^#[\da-f]{6}$/i.test(css) ? parseHex(css) : null;
	return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]) };
}

function linearize(channel: number): number {
	const value = channel / 255;
	return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(color: Rgb): number {
	return 0.2126 * linearize(color.r) + 0.7152 * linearize(color.g) + 0.0722 * linearize(color.b);
}

export function contrastRatio(foreground: string, background: string): number {
	const a = relativeLuminance(parseHex(foreground));
	const b = relativeLuminance(parseHex(background));
	return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function isMulberryFocusColor(css: string): boolean {
	const actual = parseCssRgb(css);
	const expected = parseHex(tokens.colors['peach-deep']);
	return actual?.r === expected.r && actual.g === expected.g && actual.b === expected.b;
}

export function isMulberryShadow(boxShadow: string): boolean {
	const colors = boxShadow.match(/rgba?\([^)]+\)/g) ?? [];
	return colors.length > 0 && colors.every(isMulberryFocusColor);
}
