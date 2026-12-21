import { json, type RequestHandler } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { seedBlocking } from '../../../../../scripts/seed-blocking';

export const _requiredRole: Role = 'anonymous';

/** Dev-only: reset US-SAFE-02 / MSG-01 block fixtures for idempotent Playwright runs. */
export const POST: RequestHandler = async () => {
	if (process.env.ALLOW_DEV_HELPERS !== '1') {
		return new Response('Not found', { status: 404 });
	}

	const db = getDb();
	await seedBlocking(db);

	return json({ data: { reseeded: true } });
};
