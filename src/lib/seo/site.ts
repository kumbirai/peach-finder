export const SITE_NAME = 'Peach Finder';
export const BRAND_SOCIAL_IMAGE_PATH = '/brand/peach-fold/social-share.jpg';
export const BRAND_SOCIAL_IMAGE_ALT = 'Peach Finder. Make time for a massage.';

/** Registered production apex hostname (no scheme, no www). */
export const REGISTERED_DOMAIN = 'peach-finder.com';

/** Canonical HTTPS origin for production — set `PUBLIC_APP_ORIGIN` to this value in deploy. */
export const PRODUCTION_APP_ORIGIN = `https://${REGISTERED_DOMAIN}`;

/** Support inbox — server-side delivery only; use {@link CONTACT_PAGE_PATH} in the UI. */
export const SUPPORT_EMAIL = `support@${REGISTERED_DOMAIN}`;

export const CONTACT_PAGE_PATH = '/contact';

/** Default transactional sender when `SMTP_FROM` is unset (dev only). */
export const TRANSACTIONAL_EMAIL_ADDRESS = `noreply@${REGISTERED_DOMAIN}`;

export const TRANSACTIONAL_EMAIL_FROM = `${SITE_NAME} <${TRANSACTIONAL_EMAIL_ADDRESS}>`;

export const DEFAULT_SITE_DESCRIPTION =
	'Find trusted massage therapists who are available now. Search by area and service, view rich profiles, and message providers directly — no booking middleman.';

export const PROVIDER_JOB_TITLE = 'Massage therapist';

/** Public HTML routes we always include in the sitemap (path only, no origin). */
export const STATIC_SITEMAP_PATHS = ['/', '/safety', '/contact', '/terms', '/privacy'] as const;

export const AREA_LANDING_PATH_PREFIX = '/massage-therapists';

export function areaLandingPath(slug: string): string {
	const trimmed = slug.trim();
	if (!trimmed) return AREA_LANDING_PATH_PREFIX;
	return `${AREA_LANDING_PATH_PREFIX}/${encodeURIComponent(trimmed)}`;
}
