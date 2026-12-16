export const MODERATION_ACTION_KINDS = [
	'remove_photo',
	'remove_review',
	'unpublish',
	'suspend',
	'reinstate',
	'revoke_badge'
] as const;

export type ModerationActionKind = (typeof MODERATION_ACTION_KINDS)[number];

export type ReportModerationTarget = 'profile' | 'review' | 'photo' | 'thread';

/** Actions that apply to the reported target. Reinstate stays on the account tools. */
export function actionsForReportTarget(target: ReportModerationTarget): ModerationActionKind[] {
	switch (target) {
		case 'photo':
			return ['remove_photo', 'suspend'];
		case 'review':
			return ['remove_review', 'suspend'];
		case 'profile':
			return ['unpublish', 'suspend', 'revoke_badge'];
		case 'thread':
			return ['suspend'];
	}
}

export function auditActionForModeration(action: ModerationActionKind): string {
	switch (action) {
		case 'revoke_badge':
			return 'identity.revoke';
		default:
			return `moderation.${action}`;
	}
}
