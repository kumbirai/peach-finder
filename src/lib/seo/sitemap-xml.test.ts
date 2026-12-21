import { describe, expect, it } from 'vitest';
import { buildSitemapXml } from './sitemap-xml';

describe('buildSitemapXml', () => {
	it('escapes XML and emits lastmod dates', () => {
		const xml = buildSitemapXml([
			{
				loc: 'https://peach.example/?q=a&b=c',
				lastmod: new Date('2026-12-17T12:00:00.000Z')
			}
		]);
		expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
		expect(xml).toContain('<loc>https://peach.example/?q=a&amp;b=c</loc>');
		expect(xml).toContain('<lastmod>2026-12-17</lastmod>');
	});
});
