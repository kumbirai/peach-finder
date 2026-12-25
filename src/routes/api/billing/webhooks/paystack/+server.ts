import { json, type RequestHandler } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import {
	parsePaystackWebhookBody,
	PAYSTACK_SIGNATURE_HEADER,
	paystackWebhookSigningSecret,
	paystackWebhookSourceAllowed,
	processPaystackWebhook,
	verifyPaystackWebhookSignature
} from '$lib/server/modules/listing-billing';

export const _requiredRole: Role = 'anonymous';

/** Paystack webhook (billing LLD §6): source address and signature first, before anything is read or written. */
export const POST: RequestHandler = async ({ request, locals }) => {
	if (!paystackWebhookSourceAllowed(locals.auth.ipAddress)) {
		return new Response('Forbidden', { status: 403 });
	}
	const rawBody = await request.text();
	const signingSecret = paystackWebhookSigningSecret();
	const verified =
		signingSecret !== null &&
		verifyPaystackWebhookSignature({
			rawBody,
			header: request.headers.get(PAYSTACK_SIGNATURE_HEADER),
			signingSecret,
			now: new Date()
		});
	if (!verified) {
		return new Response('Invalid signature', { status: 401 });
	}

	const event = parsePaystackWebhookBody(rawBody);
	if (!event) {
		return json({ error: 'Invalid webhook payload' }, { status: 400 });
	}

	const result = await processPaystackWebhook(getDb(), event, locals.correlationId, new Date());
	return json({ data: result });
};
