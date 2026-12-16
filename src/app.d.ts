import type { DiscoveryContinuation } from '$lib/discovery/continuation-history';
import type { AuthContext } from '$lib/server/shared/auth-context';

declare global {
	namespace App {
		interface Error {
			correlationId?: string;
		}
		interface Locals {
			auth: AuthContext;
			correlationId: string;
		}
		interface PageState {
			discoveryContinuation?: DiscoveryContinuation;
		}
	}
}

export {};
