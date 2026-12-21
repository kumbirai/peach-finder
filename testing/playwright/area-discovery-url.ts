/** Regex for canonical area landing paths (`/massage-therapists/{slug}`). */
export function areaLandingPathPattern(slug: string): RegExp {
	return new RegExp(`/massage-therapists/${slug}(?:\\?|$)`);
}

export function isAreaLandingPath(pathname: string, slug: string): boolean {
	return pathname === `/massage-therapists/${slug}`;
}
