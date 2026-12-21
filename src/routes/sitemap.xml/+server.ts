import type { RequestHandler } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { publicAppOrigin } from '$lib/server/env';
import { buildPublicSitemapXml } from '$lib/server/seo/sitemap-response';

export const _requiredRole: Role = 'anonymous';

export const GET: RequestHandler = async () => {
	const db = getDb();
	const body = await buildPublicSitemapXml(db, publicAppOrigin());
	return new Response(body, {
		headers: {
			'content-type': 'application/xml; charset=utf-8',
			'cache-control': 'public, max-age=900'
		}
	});
};
