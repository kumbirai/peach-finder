import { json, type RequestHandler } from '@sveltejs/kit';
import {
	isModerationActionKind,
	moderationTargetNotFoundMessage
} from '$lib/admin/moderation-copy';
import { parseAdminTargetId } from '$lib/admin/target-id';
import { getDb } from '$lib/server/db';
import { loadModerationPreview } from '$lib/server/admin/moderation-preview';
import type { Role } from '$lib/server/shared/auth-context';
import { success } from '$lib/server/shared/api';

export const _requiredRole: Role = 'admin';

export const GET: RequestHandler = async ({ url }) => {
	const action = url.searchParams.get('action') ?? '';
	const targetId = url.searchParams.get('targetId') ?? '';
	if (!isModerationActionKind(action)) {
		return json(
			{ error: { code: 'VALIDATION_FAILED', message: 'Choose a moderation action.' } },
			{ status: 422 }
		);
	}
	const parsed = parseAdminTargetId(targetId);
	if (!parsed.ok) {
		return json({ error: { code: 'VALIDATION_FAILED', message: parsed.message } }, { status: 422 });
	}
	const preview = await loadModerationPreview(getDb(), action, parsed.id);
	if (!preview) {
		return json(
			{ error: { code: 'NOT_FOUND', message: moderationTargetNotFoundMessage(action) } },
			{ status: 404 }
		);
	}
	return json(success(preview));
};
