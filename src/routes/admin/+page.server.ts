import type { PageServerLoad } from './$types';
import { loadOpsKpis } from '$lib/server/admin/ops-kpi';
import { getDb } from '$lib/server/db';
import { listIdentityAttention, listOpenReportCases } from '$lib/server/modules/trust-and-safety';
import type { Role } from '$lib/server/shared/auth-context';

export const _requiredRole: Role = 'admin';

export const load: PageServerLoad = async ({ url }) => {
	const db = getDb();
	const now = new Date();
	const [kpis, identityAttention, reportCases] = await Promise.all([
		loadOpsKpis(db, now, url.searchParams.get('range')),
		listIdentityAttention(db, now, 5),
		listOpenReportCases(db, now, {
			page: 1,
			reason: null,
			sort: 'severity',
			search: '',
			pageSize: 5
		})
	]);
	return {
		kpis,
		updatedAt: now.toISOString(),
		identityAttention,
		reportAttention: reportCases.cases.map((reportCase) => ({
			reportId: reportCase.primaryReportId,
			label: reportCase.targetLabel,
			openCount: reportCase.openCount,
			queueAgeLabel: reportCase.queueAgeLabel,
			overdue: reportCase.overdue
		}))
	};
};
