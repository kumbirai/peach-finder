import { useCaseErrorToHttp } from '$lib/server/shared/api';
import type { UseCaseError } from '$lib/server/shared/result';

export function serviceSaveFailure(error: UseCaseError): { status: number; message: string } {
	if (error.kind === 'validation_failed') {
		return {
			status: 422,
			message: error.issues[0]?.message ?? 'Could not save service and tags.'
		};
	}
	const { status } = useCaseErrorToHttp(error);
	if (error.kind === 'not_found' && error.resource === 'service_tag') {
		return { status, message: 'One of those search tags is no longer offered. Choose again.' };
	}
	if (error.kind === 'not_found' && error.resource === 'service') {
		return { status, message: 'That service no longer exists. Add it again.' };
	}
	return { status, message: 'Could not save service and tags.' };
}
