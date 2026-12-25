import { redirect } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { publicAppOrigin } from '$lib/server/env';
import {
	completeHostedTopUpForOwner,
	createPaymentAdapters
} from '$lib/server/modules/listing-billing';
import { noticeForProgress } from '../../payment-notice';

export const _requiredRole: Role = 'provider';

/**
 * Back from a hosted checkout (Paystack EFT / Capitec Pay or open banking). The redirect alone
 * proves nothing, so the outcome is checked with the PSP before the billing page says it is paid.
 */
export async function load({ locals, url }) {
	const reference = url.searchParams.get('reference');
	const psp = url.searchParams.get('psp');
	if (!reference || (psp !== 'paystack' && psp !== 'open_banking')) {
		return {
			error: 'We could not tell which payment you were returning from. Nothing extra was charged.'
		};
	}

	const result = await completeHostedTopUpForOwner(
		getDb(),
		createPaymentAdapters(publicAppOrigin()),
		locals.auth.userId!,
		{ psp, reference, now: new Date(), correlationId: locals.correlationId }
	);
	if (!result.ok) {
		return {
			error:
				result.error.kind === 'unavailable'
					? 'We could not reach the payment provider to confirm your payment. If you paid, it will show on your billing page shortly.'
					: 'We could not confirm that payment. Nothing extra was charged.'
		};
	}
	const notice = noticeForProgress(result.value, {
		wasUnpublished: url.searchParams.get('from') === 'unpublished'
	});
	redirect(303, `/provider/billing?notice=${notice}`);
}
