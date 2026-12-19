import { redirect } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import {
	completePaymentMethodForOwner,
	createPaymentGateway
} from '$lib/server/modules/listing-billing';
import { publicAppOrigin } from '$lib/server/env';

export const _requiredRole: Role = 'provider';

export async function load({ locals, url }) {
	const reference = url.searchParams.get('reference');
	const returnUrl = url.searchParams.get('return') ?? '/provider/billing?payment=complete';

	if (!reference) {
		return {
			recoverable: true as const,
			error: 'We could not finish saving your card. The payment link was incomplete or expired.'
		};
	}

	const db = getDb();
	const gateway = createPaymentGateway(publicAppOrigin());
	const result = await completePaymentMethodForOwner(
		db,
		locals.auth.userId!,
		gateway,
		reference,
		new Date()
	);

	if (!result.ok) {
		return {
			recoverable: true as const,
			error:
				'We could not finish saving your card. No charge was made — return to billing to try again.'
		};
	}

	throw redirect(303, returnUrl);
}
