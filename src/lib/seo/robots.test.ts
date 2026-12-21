import { describe, expect, it } from 'vitest';
import { buildRobotsTxt } from './robots';

describe('buildRobotsTxt', () => {
	it('points crawlers at sitemap and blocks private surfaces', () => {
		const body = buildRobotsTxt({ origin: 'https://peach.example' });
		expect(body).toContain('Sitemap: https://peach.example/sitemap.xml');
		expect(body).toContain('Disallow: /admin');
		expect(body).toContain('Disallow: /api/');
		expect(body).toContain('Disallow: /messages');
		expect(body).toContain('Allow: /');
	});
});
