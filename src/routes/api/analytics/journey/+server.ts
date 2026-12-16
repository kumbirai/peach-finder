import type { RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import { getDb } from '$lib/server/db';
import { bucketSpec, consumeRateLimit } from '$lib/server/shared/rate-limit';
import { log } from '$lib/server/shared/logger';

const viewport = z.enum(['compact', 'mobile', 'desktop', 'unknown']);
const eventSchema = z.discriminatedUnion('event', [
	z.object({ event: z.literal('registration_opened'), viewport }),
	z.object({
		event: z.literal('location_resolution'),
		viewport,
		outcome: z.enum(['device', 'manual', 'denied', 'unavailable'])
	})
]);

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const parsed = eventSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return new Response(null, { status: 400 });

	const result = await consumeRateLimit(
		getDb(),
		bucketSpec('journey_metric'),
		`ip:${getClientAddress()}`,
		new Date()
	);
	if (!result.ok) return new Response(null, { status: 429 });

	log('info', 'journey metric', parsed.data);
	return new Response(null, { status: 204 });
};
