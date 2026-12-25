import { json, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { publicAppOrigin } from '$lib/server/env';
import {
	parsePaystackWebhookBody,
	processOpenBankingWebhook,
	processPaystackWebhook
} from '$lib/server/modules/listing-billing';
import { getFakePaymentGateway } from '$lib/server/modules/listing-billing/infra/fake-payment-gateway';
import { getFakeOpenBankingProvider } from '$lib/server/modules/listing-billing/infra/fake-open-banking';
import { dispatchUndispatchedBillingSubscribers } from '$lib/server/modules/listing-billing/infra/dev-dispatch';

export const _requiredRole: Role = 'anonymous';

const BodySchema = z.object({
	reference: z.string().min(1),
	psp: z.enum(['paystack', 'open_banking']).default('paystack')
});

/**
 * Dev-only: re-deliver the webhook a fake PSP would send for a transaction it knows — the way to
 * test replay idempotency and lost-then-late webhooks. Returns the signed body for replaying
 * through the public webhook route too.
 */
export const POST: RequestHandler = async ({ request }) => {
	if (process.env.ALLOW_DEV_HELPERS !== '1') {
		return new Response('Not found', { status: 404 });
	}
	const body = BodySchema.safeParse(await request.json().catch(() => ({})));
	if (!body.success) {
		return json({ error: 'Invalid body' }, { status: 422 });
	}

	const db = getDb();
	const correlationId = crypto.randomUUID();
	const origin = publicAppOrigin();
	if (body.data.psp === 'open_banking') {
		const fake = getFakeOpenBankingProvider(origin);
		const webhook = fake.buildWebhook(body.data.reference);
		if (!webhook) return json({ error: 'Unknown or unfinished transaction' }, { status: 404 });
		const headers = new Headers({ 'x-fake-open-banking-signature': webhook.signature });
		const event = fake.parseWebhook(webhook.body, headers);
		if (!event) return json({ error: 'Fake webhook did not verify' }, { status: 500 });
		const result = await processOpenBankingWebhook(db, event, correlationId, new Date());
		await dispatchUndispatchedBillingSubscribers(db);
		return json({ data: { ...result, webhookBody: webhook.body, signature: webhook.signature } });
	}

	const webhook = getFakePaymentGateway(origin).buildWebhook(body.data.reference);
	if (!webhook) return json({ error: 'Unknown or unfinished transaction' }, { status: 404 });
	const event = parsePaystackWebhookBody(webhook.body);
	if (!event) return json({ error: 'Fake webhook did not parse' }, { status: 500 });
	const result = await processPaystackWebhook(db, event, correlationId, new Date());
	await dispatchUndispatchedBillingSubscribers(db);
	return json({ data: { ...result, webhookBody: webhook.body, signature: webhook.signature } });
};
