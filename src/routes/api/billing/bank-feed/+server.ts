import { json, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import {
	BANK_FEED_SIGNATURE_HEADER,
	bankFeedSecret,
	ingestBankFeed,
	verifyTimestampedSignature
} from '$lib/server/modules/listing-billing';
import { success, useCaseErrorToHttp } from '$lib/server/shared/api';

export const _requiredRole: Role = 'anonymous';

const MAX_LINES = 500;

const isoDate = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/)
	.refine((value) => {
		const date = new Date(`${value}T00:00:00.000Z`);
		return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
	}, 'Use a real calendar date.');

const BodySchema = z.object({
	lines: z
		.array(
			z.object({
				transactionId: z.string().trim().min(1).max(128),
				postedOn: isoDate,
				amountCents: z.number().int(),
				description: z.string().trim().min(1).max(500)
			})
		)
		.min(1)
		.max(MAX_LINES)
});

/**
 * Automated bank feed (FR-ADM-10, billing LLD §13.4): a bank connector posts credit lines, which
 * join the reconciliation queue for an admin to apply. Authenticated by signature, not session.
 */
export const POST: RequestHandler = async ({ request, locals }) => {
	const secret = bankFeedSecret();
	if (!secret) return new Response('Not found', { status: 404 });

	const rawBody = await request.text();
	const verified = verifyTimestampedSignature({
		algorithm: 'sha256',
		rawBody,
		header: request.headers.get(BANK_FEED_SIGNATURE_HEADER),
		secret,
		now: new Date()
	});
	if (!verified) return new Response('Invalid signature', { status: 401 });

	let payload: unknown;
	try {
		payload = JSON.parse(rawBody);
	} catch {
		payload = null;
	}
	const body = BodySchema.safeParse(payload);
	if (!body.success) {
		const http = useCaseErrorToHttp({
			kind: 'validation_failed',
			issues: body.error.issues.map((issue) => ({
				path: issue.path.join('.'),
				message: issue.message
			}))
		});
		return json(http.body, { status: http.status });
	}

	const result = await ingestBankFeed(getDb(), {
		lines: body.data.lines,
		now: new Date(),
		correlationId: locals.correlationId
	});
	return json(success(result));
};
