import { describe, expect, it } from 'vitest';
import { totpSetupQrSvg } from './totp-qr';

describe('totpSetupQrSvg', () => {
	it('renders a local SVG without a remote image or script', async () => {
		const svg = await totpSetupQrSvg(
			'otpauth://totp/Peach%20Finder:admin@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Peach%20Finder'
		);
		expect(svg.startsWith('<svg')).toBe(true);
		expect(svg).toContain('</svg>');
		expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
		expect(svg).not.toContain('<script');
		const withoutNamespace = svg.replaceAll('xmlns="http://www.w3.org/2000/svg"', '');
		expect(withoutNamespace).not.toContain('https://');
		expect(withoutNamespace).not.toContain('http://');
	});
});
