const THOUSANDS_SEPARATOR = ' ';

/**
 * The one way prices are shown (M-09): "R650", "R1 200", "R99.50". Cents appear only when they
 * are not zero, and thousands are grouped with a non-breaking space so a price never wraps.
 */
export function formatRand(cents: number): string {
	const sign = cents < 0 ? '-' : '';
	const absolute = Math.abs(Math.round(cents));
	const [whole = '0', fraction] = (absolute / 100).toFixed(absolute % 100 === 0 ? 0 : 2).split('.');
	const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, THOUSANDS_SEPARATOR);
	return `${sign}R${grouped}${fraction ? `.${fraction}` : ''}`;
}
