import type { UserId } from '../../shared/ids';
import { removeBlock, insertBlock } from './infra/block-commands';
import { listBlocksForUser } from './infra/block-queries';
import { createUnblockUser } from './app/unblock-user';
import { createBlockUser } from './app/block-user';
import { createListBlocks } from './app/list-blocks';
import { createVerificationClaimUseCases } from './app/submit-verification-claim';
import { validateIdentityDocPhotos } from '../media-processing';
import { isThreadParticipant } from '../direct-messaging';
import { getPublicProfile } from '../provider-profile';
import { anonymousAuth } from '../../shared/auth-context';
import { insertReport } from './infra/report-commands';
import { createFileReport } from './app/file-report';
import { getOwnVerificationStatus } from './infra/verification-status-read';
import {
	hasPendingVerificationCase,
	createPendingVerificationCase
} from './infra/verification-commands';

export { getSafetyInfo } from './app/get-safety-info';
export const fileReport = createFileReport({
	isThreadParticipant,
	profileExists: async (db, profileId) =>
		(await getPublicProfile(db, profileId, anonymousAuth('127.0.0.1'))).ok,
	insertReport
});
export const blockUser = createBlockUser({ insertBlock });
export const unblockUser = createUnblockUser({ removeBlock });
export const listBlocks = createListBlocks({ listBlocksForUser });
export { getBlockPairCreatedAt } from './infra/block-queries';
export type { BlockListItem } from './app/list-blocks';
export { loadBadgeDisplayState, loadOwnerBadgeNotice } from './infra/badge-read';
export {
	BADGE_SUPPRESSION_REASON,
	BADGE_SUPPRESSION_RESUBMIT_REASON,
	handleIdentityAttributesChanged,
	handleBadgeFlagEvent
} from './infra/identity-change-subscription';
export { grantIdentityBadgeDev } from './infra/grant-badge-dev';
export {
	runActiveThisWeekJob,
	evaluateActiveThisWeekSignals,
	type ActiveThisWeekJobResult
} from './infra/active-this-week-job';
export {
	runIdentityDocPurgeJob,
	type IdentityDocPurgeJobResult
} from './infra/identity-doc-purge-job';
export {
	ACTIVE_THIS_WEEK_WINDOW_MS,
	isActiveThisWeek,
	activeThisWeekWindowStart,
	type ActiveThisWeekSignals
} from './domain/active-this-week';
export {
	listIdentityQueue,
	listIdentityAttention,
	getIdentityQueueStats,
	type IdentityQueueItem,
	type IdentityQueueStats
} from './infra/identity-queue-queries';
const verificationClaims = createVerificationClaimUseCases({
	validatePhotos: validateIdentityDocPhotos,
	getStatus: getOwnVerificationStatus,
	findOpenCase: hasPendingVerificationCase,
	insertPendingCase: createPendingVerificationCase
});
export const { submitVerificationClaim, resubmitVerificationClaim } = verificationClaims;
export type { VerificationCaseDto } from './app/submit-verification-claim';
export { getOwnVerificationStatus };
export type { VerificationOwnerStatus, VerificationOwnerView } from './domain/verification-status';
export {
	approveVerification,
	rejectVerification,
	verificationCaseReferencesPhoto,
	type VerificationDecisionResult
} from './infra/verification-commands';
export {
	listReportsQueue,
	listReportsQueuePage,
	REPORTS_QUEUE_PAGE_SIZE,
	type ReportsQueueQuery,
	getReportsQueueStats,
	getReportReporterId,
	reportMatchesThread,
	getReportContext,
	findOpenReport,
	countModerationActionsForTarget,
	listOpenReportCases,
	findOpenReportCaseByMember,
	REPORT_CASE_PAGE_SIZE,
	type OpenReportCase,
	type OpenReportCaseMember,
	type OpenReportCaseQuery,
	type OpenReportCasePage,
	type ReportQueueItem,
	type ReportsQueueStats,
	type ReportHistoryItem
} from './infra/reports-queue-queries';
export { actionsForReportTarget } from './domain/moderation-actions';
export {
	dismissReport,
	actOnReport,
	type ReportResolutionResult,
	type ModerationActionKind
} from './infra/report-resolution-commands';
export {
	removePhoto,
	removeReview,
	unpublishProfile,
	suspendAccount,
	reinstateAccount,
	revokeBadge,
	type ModerationCommandResult
} from './infra/moderation-commands';
export {
	getAccountTrustSummary,
	type AccountReportHistoryItem,
	type AccountModerationHistoryItem,
	type AccountTrustSummary
} from './infra/account-lookup-queries';

export async function exportFor(_userId: UserId): Promise<Record<string, never>> {
	return {};
}
