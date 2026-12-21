export type SitemapUrl = {
	loc: string;
	lastmod?: Date;
};

function escapeXml(text: string): string {
	return text
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&apos;');
}

function formatLastmod(date: Date): string {
	return date.toISOString().slice(0, 10);
}

export function buildSitemapXml(urls: SitemapUrl[]): string {
	const body = urls
		.map((entry) => {
			const lastmod =
				entry.lastmod != null ? `\n    <lastmod>${formatLastmod(entry.lastmod)}</lastmod>` : '';
			return `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>${lastmod}\n  </url>`;
		})
		.join('\n');

	return (
		'<?xml version="1.0" encoding="UTF-8"?>\n' +
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
		body +
		'\n</urlset>\n'
	);
}
