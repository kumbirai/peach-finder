import { safeReturnPath } from './post-auth-redirect';
import { parseGatedAction } from './sign-in-intent';

export type PasswordRecoveryContext = {
	returnTo: string;
	action: ReturnType<typeof parseGatedAction>;
	providerProfileId: string | null;
};

export function parsePasswordRecoveryContext(
	url: URL | { searchParams: URLSearchParams }
): PasswordRecoveryContext {
	const params = url.searchParams;
	return {
		returnTo: safeReturnPath(params.get('returnTo') ?? '/'),
		action: parseGatedAction(params.get('action')),
		providerProfileId: params.get('providerProfileId')
	};
}

export function passwordRecoveryQuery(context: PasswordRecoveryContext): string {
	const parts = [`returnTo=${encodeURIComponent(context.returnTo)}`];
	if (context.action) parts.push(`action=${encodeURIComponent(context.action)}`);
	if (context.providerProfileId) {
		parts.push(`providerProfileId=${encodeURIComponent(context.providerProfileId)}`);
	}
	return parts.join('&');
}

export function signInAfterResetHref(context: PasswordRecoveryContext): string {
	return `/sign-in?reset=1&${passwordRecoveryQuery(context)}`;
}
