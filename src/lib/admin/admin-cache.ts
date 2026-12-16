/** Admin HTML and API responses must not be restored from the back-forward cache. */
export function adminCacheHeaders(pathname: string): Record<string, string> | null {
	if (pathname === '/admin' || pathname.startsWith('/admin/')) {
		return {
			'cache-control': 'no-store',
			pragma: 'no-cache'
		};
	}
	return null;
}
