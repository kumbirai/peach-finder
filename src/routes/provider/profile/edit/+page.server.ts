import { fail, redirect, type Actions } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { getDb } from '$lib/server/db';
import {
	listActiveLanguages,
	listActiveServiceTags,
	loadOwnerProfile,
	updateIntro,
	updatePhoneVisibility,
	INTRO_MAX_LENGTH
} from '$lib/server/modules/provider-profile';

export const _requiredRole: Role = 'provider';

export async function load({ locals }) {
	const db = getDb();
	const profile = await loadOwnerProfile(db, locals.auth.userId!);
	if (!profile) {
		redirect(303, '/provider/register');
	}
	if (profile.publishState === 'draft') {
		redirect(303, '/provider/onboarding');
	}

	const [languages, serviceTags] = await Promise.all([
		listActiveLanguages(db),
		listActiveServiceTags(db)
	]);
	const languageNames = new Map(languages.map((language) => [language.code, language.name]));
	const tagNames = new Map(serviceTags.map((tag) => [tag.id, tag.name]));

	return {
		profile,
		languageNames: profile.languageCodes.map((code) => languageNames.get(code) ?? code),
		serviceTagNames: Object.fromEntries(
			profile.services.flatMap((service) =>
				service.matchedTagId ? [[service.id, tagNames.get(service.matchedTagId) ?? '']] : []
			)
		) as Record<string, string>,
		introMaxLength: INTRO_MAX_LENGTH
	};
}

export const actions: Actions = {
	saveIntro: async ({ request, locals }) => {
		const db = getDb();
		const data = await request.formData();
		const intro = String(data.get('intro') ?? '');
		const result = await updateIntro(
			db,
			locals.auth.userId!,
			intro,
			crypto.randomUUID(),
			new Date()
		);
		if (!result.ok) {
			if (result.error.kind === 'validation_failed') {
				return fail(422, { issues: result.error.issues, intro });
			}
			return fail(400, { message: 'Could not save your introduction.' });
		}
		return { saved: true as const, intro: intro.trim() };
	},
	savePhoneVisibility: async ({ request, locals }) => {
		const db = getDb();
		const data = await request.formData();
		const visible = String(data.get('visible') ?? '') === 'true';
		const result = await updatePhoneVisibility(
			db,
			locals.auth.userId!,
			visible,
			crypto.randomUUID(),
			new Date()
		);
		if (!result.ok) {
			return fail(400, { message: 'Could not save your phone visibility setting.' });
		}
		return { saved: true as const, phoneVisible: visible };
	}
};
