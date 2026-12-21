import type { RequestHandler } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { publicAppOrigin } from '$lib/server/env';
import { buildRobotsTxt } from '$lib/seo/robots';

export const _requiredRole: Role = 'anonymous';

export const GET: RequestHandler = async () => {
	const body = buildRobotsTxt({ origin: publicAppOrigin() });
	return new Response(body, {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'public, max-age=3600'
		}
	});
};
