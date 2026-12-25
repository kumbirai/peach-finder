import { error, fail, redirect, type Actions } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { publicAppOrigin } from '$lib/server/env';
import {
	parsePaystackWebhookBody,
	processOpenBankingWebhook,
	processPaystackWebhook
} from '$lib/server/modules/listing-billing';
import { getFakePaymentGateway } from '$lib/server/modules/listing-billing/infra/fake-payment-gateway';
import {
	FAKE_OPEN_BANKING_SIGNATURE_HEADER,
	getFakeOpenBankingProvider
} from '$lib/server/modules/listing-billing/infra/fake-open-banking';

export const _requiredRole: Role = 'provider';

/**
 * Dev-only stand-in for a PSP's hosted checkout (Paystack EFT / Capitec Pay, open banking). It
 * exists only where the fakes do: with dev helpers on and no live Paystack key.
 */
function assertFakeCheckout(): void {
	if (process.env.ALLOW_DEV_HELPERS !== '1' || process.env.PAYSTACK_SECRET_KEY?.trim()) {
		error(404, 'Not found');
	}
}

type Psp = 'paystack' | 'open_banking';

function pspFrom(value: string | null): Psp | null {
	return value === 'paystack' || value === 'open_banking' ? value : null;
}

export function load({ url }) {
	assertFakeCheckout();
	const psp = pspFrom(url.searchParams.get('psp'));
	const reference = url.searchParams.get('reference');
	if (!psp || !reference) error(404, 'Not found');
	return { psp, reference };
}

export const actions: Actions = {
	complete: async ({ request, locals }) => {
		assertFakeCheckout();
		const form = await request.formData();
		const psp = pspFrom(String(form.get('psp') ?? ''));
		const reference = String(form.get('reference') ?? '');
		const outcome = String(form.get('outcome') ?? '');
		const deliverWebhook = form.get('deliverWebhook') === 'on';
		if (!psp || !reference || !['success', 'failed', 'abandoned'].includes(outcome)) {
			return fail(422, { message: 'Choose how the payment should end.' });
		}
		const origin = publicAppOrigin();
		const fake =
			psp === 'paystack' ? getFakePaymentGateway(origin) : getFakeOpenBankingProvider(origin);
		const callback = fake.completeHostedPayment(
			reference,
			outcome as 'success' | 'failed' | 'abandoned'
		);
		if (!callback) return fail(422, { message: 'That checkout has already finished or expired.' });

		if (deliverWebhook && outcome !== 'abandoned') {
			const webhook = fake.buildWebhook(reference);
			if (webhook && psp === 'paystack') {
				const event = parsePaystackWebhookBody(webhook.body);
				if (event) await processPaystackWebhook(getDb(), event, locals.correlationId, new Date());
			} else if (webhook) {
				const event = getFakeOpenBankingProvider(origin).parseWebhook(
					webhook.body,
					new Headers({ [FAKE_OPEN_BANKING_SIGNATURE_HEADER]: webhook.signature })
				);
				if (event)
					await processOpenBankingWebhook(getDb(), event, locals.correlationId, new Date());
			}
		}
		redirect(303, callback);
	}
};
