const LABELS: Record<string, string> = {
	'moderation.unpublish': 'Unpublish profile',
	'moderation.suspend': 'Suspend account',
	'moderation.reinstate': 'Reinstate account',
	'moderation.remove_photo': 'Remove photo',
	'moderation.remove_review': 'Remove review',
	'identity.revoke': 'Revoke identity badge',
	'identity.approve': 'Approve identity',
	'identity.reject': 'Reject identity',
	'report.act': 'Act on report',
	'report.dismiss': 'Dismiss report',
	'admin.export_user_data': 'Export user data',
	'session.revoke_others': 'Signed out other sessions',
	'platform-configuration.lexicon_change': 'Change lexicon',
	'platform-configuration.config_change': 'Change setting'
};

export const AUDIT_ACTION_OPTIONS = Object.entries(LABELS).map(([value, label]) => ({
	value,
	label
}));

/** Human label for an audit action code. The code itself stays available for search. */
export function auditActionLabel(action: string): string {
	if (LABELS[action]) return LABELS[action];
	return action
		.split(/[._]/)
		.filter(Boolean)
		.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
		.join(' ');
}

const REASONS: Record<string, string> = {
	password_change: 'Password changed'
};

export function auditReasonLabel(reason: string | null): string {
	if (!reason) return '—';
	return REASONS[reason] ?? reason;
}
