import { json, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { bucketSpec, consumeRateLimit } from '$lib/server/shared/rate-limit';
import { success, useCaseErrorToHttp } from '$lib/server/shared/api';
import { resolveDeviceSearchArea } from '$lib/server/modules/discovery-search';

export const _requiredRole: Role = 'anonymous';

const coordinates = z.object({
	lat: z.number().min(-90).max(90),
	lng: z.number().min(-180).max(180)
});

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const db = getDb();
	const limited = await consumeRateLimit(
		db,
		bucketSpec('search_suggest'),
		`ip:${getClientAddress()}`,
		new Date()
	);
	if (!limited.ok) {
		const mapped = useCaseErrorToHttp(limited.error);
		return json(mapped.body, { status: mapped.status });
	}

	const position = coordinates.safeParse(await request.json().catch(() => null));
	if (!position.success) {
		return json(
			{ error: { code: 'VALIDATION', message: 'Enter a location to search near.', fields: null } },
			{ status: 422 }
		);
	}

	const { lat, lng } = position.data;
	const area = await resolveDeviceSearchArea(db, lat, lng);
	if (!area) {
		return json(
			{
				error: {
					code: 'NOT_FOUND',
					message: 'No supported area is near this location.',
					fields: null
				}
			},
			{ status: 404 }
		);
	}

	return json(success({ areaSlug: area.slug, areaName: area.name }));
};
