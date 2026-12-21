import type { PageServerLoad } from './$types';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import { listUnmatchedQueries } from '$lib/server/modules/discovery-search/infra/unmatched-queries';

export const _requiredRole: Role = 'admin';

export const load: PageServerLoad = async () => ({ queries: await listUnmatchedQueries(getDb()) });
