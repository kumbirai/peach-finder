import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { moderationFieldErrors } from '$lib/admin/moderation-form';
import {
	isModerationActionKind,
	moderationActionTitle,
	moderationTargetNotFoundMessage,
	type ModerationActionKind
} from '$lib/admin/moderation-copy';
import { getDb } from '$lib/server/db';
import { loadModerationPreview } from '$lib/server/admin/moderation-preview';
import {
	reinstateAccount,
	removePhoto,
	removeReview,
	revokeBadge,
	suspendAccount,
	unpublishProfile
} from '$lib/server/modules/trust-and-safety';
import type { Role } from '$lib/server/shared/auth-context';
import { asId, InvalidIdError } from '$lib/server/shared/ids';
import { MODERATION_ACTION_KINDS } from '$lib/server/modules/trust-and-safety/domain/moderation-actions';

export const _requiredRole: Role = 'admin';

export const load: PageServerLoad = async ({ url }) => {
	const requested = url.searchParams.get('action') ?? '';
	const action = isModerationActionKind(requested) ? requested : 'unpublish';
	return {
		actions: MODERATION_ACTION_KINDS.map((value) => ({
			value,
			label: moderationActionTitle(value)
		})),
		initialAction: action,
		initialTargetId: url.searchParams.get('targetId') ?? ''
	};
};

function kept(action: string, targetId: string, reason: string, part: string | null) {
	return { action, targetId, reason, part };
}

export const actions: Actions = {
	moderate: async ({ request, locals }) => {
		const form = await request.formData();
		const action = String(form.get('action') ?? '');
		const reason = String(form.get('reason') ?? '');
		const targetId = String(form.get('targetId') ?? '');
		const part = form.get('part') === 'reply' ? 'reply' : null;
		const fieldErrors = moderationFieldErrors({ action, targetId, reason });
		if (Object.keys(fieldErrors).length > 0) {
			const message =
				fieldErrors.reason ?? fieldErrors.targetId ?? fieldErrors.action ?? 'Check the form.';
			return fail(422, { message, fieldErrors, ...kept(action, targetId, reason, part) });
		}

		const kind = action as ModerationActionKind;
		const trimmedReason = reason.trim();
		let id: string;
		try {
			id = asId(targetId.trim());
		} catch (error) {
			if (error instanceof InvalidIdError) {
				return fail(422, {
					message: "That isn't a valid ID. Paste the full ID from Accounts or the report.",
					fieldErrors: {
						targetId: "That isn't a valid ID. Paste the full ID from Accounts or the report."
					},
					...kept(action, targetId, reason, part)
				});
			}
			throw error;
		}

		const base = {
			adminId: locals.auth.userId!,
			reason: trimmedReason,
			idempotencyKey: request.headers.get('Idempotency-Key'),
			correlationId: locals.correlationId,
			now: new Date()
		};

		const db = getDb();
		const preview = await loadModerationPreview(db, kind, id);
		if (!preview) {
			const message = moderationTargetNotFoundMessage(kind);
			return fail(404, {
				message,
				fieldErrors: { targetId: message },
				...kept(action, targetId, reason, part)
			});
		}
		const run = async () => {
			switch (kind) {
				case 'remove_photo':
					return removePhoto(db, { ...base, photoId: asId<'PhotoId'>(id) });
				case 'remove_review':
					return part === 'reply'
						? removeReview(db, { ...base, reviewId: asId<'ReviewId'>(id), part: 'reply' })
						: removeReview(db, { ...base, reviewId: asId<'ReviewId'>(id) });
				case 'unpublish':
					return unpublishProfile(db, {
						...base,
						providerProfileId: asId<'ProviderProfileId'>(id)
					});
				case 'suspend':
					return suspendAccount(db, { ...base, userId: asId<'UserId'>(id) });
				case 'reinstate':
					return reinstateAccount(db, { ...base, userId: asId<'UserId'>(id) });
				case 'revoke_badge':
					return revokeBadge(db, { ...base, providerProfileId: asId<'ProviderProfileId'>(id) });
			}
		};

		const result = await run();
		if (!result.ok) {
			return fail(422, {
				message: 'Could not complete this moderation action.',
				fieldErrors: {},
				...kept(action, targetId, reason, part)
			});
		}

		return {
			success: true,
			action: kind,
			targetId: id,
			message: `${moderationActionTitle(kind)} recorded for ${preview.displayName}.`,
			canUndo: kind === 'suspend'
		};
	}
};
