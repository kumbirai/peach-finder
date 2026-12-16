import { fail } from '@sveltejs/kit';
import type { UseCaseError } from '$lib/server/shared/result';
import { useCaseErrorToHttp } from '$lib/server/shared/api';

export function failFromUseCase(error: UseCaseError) {
	const { status, body } = useCaseErrorToHttp(error);
	const message = body.error.message;
	if (status === 422) {
		return fail(422, { message, fields: body.error.fields });
	}
	if (status === 409) {
		return fail(409, { message });
	}
	if (status === 412) {
		return fail(412, { message });
	}
	if (status === 403) {
		return fail(403, { message });
	}
	if (status === 404) {
		return fail(404, { message });
	}
	return fail(400, { message });
}
