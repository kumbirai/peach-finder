import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { publicAppOrigin } from '$lib/server/env';
import { getFakePaymentGateway } from '$lib/server/modules/listing-billing/infra/fake-payment-gateway';
import { hostedCallbackPath } from './callback-path';

export const _requiredRole: Role = 'provider';

export function load({ url }) {
	const reference = url.searchParams.get('reference');
	const callback = url.searchParams.get('callback');
	if (!reference || !callback) {
		return { invalid: true as const };
	}
	return { invalid: false as const, reference, callback };
}

export const actions: Actions = {
	complete: async ({ request, url }) => {
		if (process.env.ALLOW_DEV_HELPERS !== '1') {
			error(404, 'Not found');
		}

		const data = await request.formData();
		const reference = String(data.get('reference') ?? '');
		const callback = String(data.get('callback') ?? '');
		const returnPath = hostedCallbackPath(callback, url.origin);
		if (!reference || !returnPath) {
			return fail(422, { message: 'Could not complete secure card capture.' });
		}

		const completed = getFakePaymentGateway(publicAppOrigin()).markCompleted(reference);
		if (!completed) {
			return fail(422, { message: 'Could not complete secure card capture.' });
		}

		redirect(303, returnPath);
	}
};
