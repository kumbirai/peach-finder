import { json, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import type { Role } from '$lib/server/shared/auth-context';
import { publicAppOrigin } from '$lib/server/env';
import { VOUCHER_ISSUERS } from '$lib/server/modules/listing-billing';
import { getFakePaymentGateway } from '$lib/server/modules/listing-billing/infra/fake-payment-gateway';
import { getFakeVoucherIssuer } from '$lib/server/modules/listing-billing/infra/fake-voucher-issuers';

export const _requiredRole: Role = 'anonymous';

const BodySchema = z.discriminatedUnion('action', [
	z.object({
		action: z.literal('arm_card_charge'),
		behaviour: z.enum(['success', 'failed', 'timeout_charged', 'timeout_not_charged'])
	}),
	z.object({
		action: z.literal('issue_voucher'),
		issuer: z.enum(VOUCHER_ISSUERS),
		pin: z.string().regex(/^\d{8,20}$/),
		valueCents: z.number().int().positive(),
		loseNextResponse: z.boolean().default(false)
	})
]);

/** Dev-only: steer the fake PSPs — decide the next card charge, mint test vouchers. */
export const POST: RequestHandler = async ({ request }) => {
	if (process.env.ALLOW_DEV_HELPERS !== '1') {
		return new Response('Not found', { status: 404 });
	}
	const body = BodySchema.safeParse(await request.json().catch(() => ({})));
	if (!body.success) {
		return json({ error: 'Invalid body' }, { status: 422 });
	}
	if (body.data.action === 'arm_card_charge') {
		getFakePaymentGateway(publicAppOrigin()).armNextCharge(body.data.behaviour);
		return json({ data: { armed: body.data.behaviour } });
	}
	getFakeVoucherIssuer(body.data.issuer).issue(body.data.pin, body.data.valueCents, {
		loseNextResponse: body.data.loseNextResponse
	});
	return json({ data: { issued: true } });
};
