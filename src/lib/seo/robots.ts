export type RobotsDirectives = {
	origin: string;
};

/**
 * Crawl rules for public SEO surfaces. Auth, admin, APIs, and dev tooling stay out of the index.
 */
export function buildRobotsTxt({ origin }: RobotsDirectives): string {
	const sitemap = new URL('/sitemap.xml', origin).href;
	const lines = [
		'User-agent: *',
		'Allow: /',
		'Disallow: /admin',
		'Disallow: /api/',
		'Disallow: /dev/',
		'Disallow: /messages',
		'Disallow: /profile',
		'Disallow: /sign-in',
		'Disallow: /verify-email',
		'Disallow: /forgot-password',
		'Disallow: /reset-password',
		'Disallow: /provider/onboarding',
		'Disallow: /provider/dashboard',
		'Disallow: /provider/billing',
		'Disallow: /provider/profile',
		'Disallow: /provider/register',
		'Disallow: /provider/verify',
		'Disallow: /provider/reviews',
		`Sitemap: ${sitemap}`,
		''
	];
	return lines.join('\n');
}
