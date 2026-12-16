import { isModerationActionKind } from './moderation-copy';
import { parseAdminTargetId } from './target-id';

export type ModerationFormInput = {
	action: string;
	targetId: string;
	reason: string;
};

/** Every moderation field is checked in one pass so the admin is not sent back twice. */
export function moderationFieldErrors(input: ModerationFormInput): Record<string, string> {
	const fieldErrors: Record<string, string> = {};
	if (!isModerationActionKind(input.action)) {
		fieldErrors.action = 'Choose a moderation action.';
	}
	const target = parseAdminTargetId(input.targetId);
	if (!target.ok) fieldErrors.targetId = target.message;
	if (!input.reason.trim()) fieldErrors.reason = 'Enter a reason before taking action.';
	return fieldErrors;
}
