import QRCode from 'qrcode';

/** Local SVG for an authenticator setup code. Never a third-party image URL. */
export async function totpSetupQrSvg(otpauthUrl: string): Promise<string> {
	const svg = await QRCode.toString(otpauthUrl, {
		type: 'svg',
		margin: 1,
		errorCorrectionLevel: 'M',
		color: { dark: '#2b2622', light: '#ffffff' }
	});
	if (!svg.startsWith('<svg') || svg.includes('<script')) {
		throw new Error('QR renderer returned an unexpected document');
	}
	return svg;
}
