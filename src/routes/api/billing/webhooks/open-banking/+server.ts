import { json, type RequestHandler } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { publicAppOrigin } from '$lib/server/env';
import {
	createPaymentAdapters,
	processOpenBankingWebhook
} from '$lib/server/modules/listing-billing';

export const _requiredRole: Role = 'anonymous';

/**
 * Open-banking PSP webhook (billing LLD §6). The adapter verifies the provider's signature before
 * anything is read; an unverified call touches no state.
 */
export const POST: RequestHandler = async ({ request, locals }) => {
	const provider = createPaymentAdapters(publicAppOrigin()).openBanking;
	if (!provider) return new Response('Not found', { status: 404 });

	const rawBody = await request.text();
	const event = provider.parseWebhook(rawBody, request.headers);
	if (!event) return new Response('Invalid signature', { status: 401 });

	const result = await processOpenBankingWebhook(getDb(), event, locals.correlationId, new Date());
	return json({ data: result });
};
