export const MODERATION_ACTION_KINDS = [
	'remove_photo',
	'remove_review',
	'unpublish',
	'suspend',
	'reinstate',
	'revoke_badge'
] as const;

export type ModerationActionKind = (typeof MODERATION_ACTION_KINDS)[number];

export function isModerationActionKind(value: string): value is ModerationActionKind {
	return (MODERATION_ACTION_KINDS as readonly string[]).includes(value);
}

export type ModerationTargetSummary = {
	displayName: string;
	email: string | null;
};

const ACTION_VERBS: Record<ModerationActionKind, string> = {
	remove_photo: 'Remove the photo from',
	remove_review: 'Remove the review on',
	unpublish: 'Unpublish',
	suspend: 'Suspend',
	reinstate: 'Reinstate',
	revoke_badge: 'Revoke the identity badge for'
};

const CONSEQUENCES: Record<ModerationActionKind, string> = {
	remove_photo: 'The photo leaves their gallery. They are told your reason.',
	remove_review:
		'The review (or only the reply, when that is selected) is removed. They are told your reason.',
	unpublish:
		'Their profile is hidden from search. They can edit it and publish it again themselves. They are told your reason.',
	suspend: 'Their sessions end now and their profile is hidden. They are told your reason.',
	reinstate: 'They can sign in again. Publishing the profile is still their own step.',
	revoke_badge:
		'The Identity verified badge is removed. The profile stays visible. They are told your reason.'
};

/** Checkbox copy for resolving the other open reports on the same target. */
export function siblingOpenReportsLabel(action: 'dismiss' | 'mark', otherCount: number): string {
	const reports = otherCount === 1 ? 'report' : 'reports';
	const verb = action === 'dismiss' ? 'Also dismiss' : 'Also mark';
	return `${verb} the other ${otherCount} open ${reports} on this target`;
}

export function moderationActionTitle(action: ModerationActionKind): string {
	switch (action) {
		case 'remove_photo':
			return 'Remove photo';
		case 'remove_review':
			return 'Remove review';
		case 'unpublish':
			return 'Unpublish profile';
		case 'suspend':
			return 'Suspend account';
		case 'reinstate':
			return 'Reinstate account';
		case 'revoke_badge':
			return 'Revoke identity badge';
	}
}

export function moderationConsequence(action: ModerationActionKind): string {
	return CONSEQUENCES[action];
}

const TARGET_NOUNS: Record<ModerationActionKind, string> = {
	remove_photo: 'photo',
	remove_review: 'review',
	unpublish: 'provider profile',
	suspend: 'account',
	reinstate: 'account',
	revoke_badge: 'provider profile'
};

export function moderationTargetNotFoundMessage(action: ModerationActionKind): string {
	return `No ${TARGET_NOUNS[action]} matches this ID.`;
}

const AUDIT_TARGET_TYPES: Record<ModerationActionKind, string> = {
	remove_photo: 'photo',
	remove_review: 'review',
	unpublish: 'provider_profile',
	suspend: 'user',
	reinstate: 'user',
	revoke_badge: 'provider_profile'
};

/** Audit-log link for the record a moderation action writes. */
export function moderationAuditHref(action: ModerationActionKind, targetId: string): string {
	const query = new URLSearchParams({ targetType: AUDIT_TARGET_TYPES[action], targetId });
	return `/admin/audit?${query.toString()}`;
}

/** Plain-language confirm line that names the person, not only the action. */
export function moderationConfirmLine(
	action: ModerationActionKind,
	target: ModerationTargetSummary,
	reason: string
): string {
	const who = target.email ? `${target.displayName} (${target.email})` : target.displayName;
	const verb = ACTION_VERBS[action];
	const trimmed = reason.trim();
	const because = trimmed ? ` They'll see your reason: “${trimmed}”.` : '';
	if (action === 'suspend') {
		return `Suspend ${who}? Their sessions end now and their profile is hidden.${because}`;
	}
	if (action === 'unpublish') {
		return `Unpublish ${who}? Their profile is hidden from search. They can edit and publish it again themselves.${because}`;
	}
	return `${verb} ${who}? ${CONSEQUENCES[action]}${because}`;
}

export function reportActionOptionLabel(action: ModerationActionKind, partyName: string): string {
	const name = partyName.trim() || 'the reported party';
	switch (action) {
		case 'suspend':
			return `Suspend ${name}'s account (reported party)`;
		case 'unpublish':
			return `Unpublish ${name}'s profile (reported party)`;
		case 'remove_photo':
			return `Remove ${name}'s photo (reported party)`;
		case 'remove_review':
			return `Remove the review on ${name}'s profile`;
		case 'revoke_badge':
			return `Revoke ${name}'s identity badge`;
		case 'reinstate':
			return `Reinstate ${name}'s account`;
	}
}
