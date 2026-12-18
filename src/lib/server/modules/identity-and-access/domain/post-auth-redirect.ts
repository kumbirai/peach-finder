import { UUID_V7_RE } from '../../../shared/ids';
import type { GatedAction } from './sign-in-intent';

const PROVIDER_HOME = '/provider/dashboard';

export function buildPostAuthRedirect(input: {
	returnTo: string;
	action: GatedAction | null;
	providerProfileId: string | null;
	messageDraft?: string | null;
	/** When true and there is no gated action, `/` becomes the provider workspace. */
	isProvider?: boolean;
}): string {
	if (input.action === 'message' && input.providerProfileId) {
		return `/messages/compose/${encodeURIComponent(input.providerProfileId)}`;
	}
	if (input.action === 'report' && input.providerProfileId) {
		return `/provider/${encodeURIComponent(input.providerProfileId)}/report`;
	}
	if (input.action === 'review' && input.providerProfileId) {
		return `/provider/${encodeURIComponent(input.providerProfileId)}/review`;
	}
	if (
		input.action === 'block' &&
		input.providerProfileId &&
		UUID_V7_RE.test(input.providerProfileId)
	) {
		return `/provider/${input.providerProfileId}/block`;
	}
	const destination = safeReturnPath(input.returnTo);
	if (input.isProvider && !input.action && (destination === '/' || destination === '')) {
		return PROVIDER_HOME;
	}
	return destination;
}

export function safeReturnPath(value: string): string {
	if (!value.startsWith('/') || value.startsWith('//')) return '/';
	if (
		[...value].some((character) => character <= ' ' || character === '\\' || character === '\u007f')
	) {
		return '/';
	}
	const origin = 'https://peach-finder.invalid';
	const target = new URL(value, origin);
	if (target.origin !== origin || target.pathname.startsWith('//')) return '/';
	return target.pathname + target.search + target.hash;
}

/** Sign-in URL when Google is unavailable, keeping the interrupted task. */
export function oauthUnavailableSignInPath(input: {
	returnTo?: string | null;
	action?: string | null;
	providerProfileId?: string | null;
	draft?: string | null;
}): string {
	const params = new URLSearchParams();
	params.set('oauth', 'unavailable');
	if (input.returnTo) params.set('returnTo', safeReturnPath(input.returnTo));
	if (input.action) params.set('action', input.action);
	if (input.providerProfileId) params.set('providerProfileId', input.providerProfileId);
	return `/sign-in?${params.toString()}`;
}

/** Return path after a verification link succeeds, with delivery confirmation. */
export function verificationReturnPath(returnTo: string, releasedMessage: boolean): string {
	const safe = safeReturnPath(returnTo);
	const url = new URL(safe, 'https://peach-finder.invalid');
	url.searchParams.set('emailVerified', '1');
	if (releasedMessage) url.searchParams.set('messageSent', '1');
	return url.pathname + url.search + url.hash;
}
