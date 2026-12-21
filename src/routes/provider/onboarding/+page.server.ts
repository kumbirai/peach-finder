import { fail, redirect, type Actions } from '@sveltejs/kit';
import type { Role } from '$lib/server/shared/auth-context';
import { parseViewportBand } from '$lib/server/shared/journey-metrics';
import { log } from '$lib/server/shared/logger';
import { getDb } from '$lib/server/db';
import { asId, type ServiceId } from '$lib/server/shared/ids';
import { listAreas } from '$lib/server/modules/platform-configuration';
import {
	saveService,
	loadOwnerProfile,
	listActiveLanguages,
	listActiveServiceTags,
	proposeServiceTag,
	publishProfileForOwner,
	setLanguages,
	linkMatchedServiceTag,
	updateArea,
	updateIntro,
	ONBOARDING_STEPS,
	formatMissingFields,
	type OnboardingStep,
	type OwnerProfileDto
} from '$lib/server/modules/provider-profile';
import { serviceSaveFailure } from './service-save-failure';

export const _requiredRole: Role = 'provider';

function parseStep(raw: string | null, profile: OwnerProfileDto): OnboardingStep {
	if (raw && ONBOARDING_STEPS.includes(raw as OnboardingStep)) {
		return raw as OnboardingStep;
	}
	return profile.onboarding.currentStep;
}

export async function load({ locals, url }) {
	const db = getDb();
	const profile = await loadOwnerProfile(db, locals.auth.userId!);
	if (!profile) {
		redirect(303, '/provider/register');
	}
	if (profile.publishState === 'published' && url.searchParams.get('edit') !== '1') {
		redirect(303, '/provider/dashboard');
	}

	const [areas, languages, serviceTags] = await Promise.all([
		listAreas(db),
		listActiveLanguages(db),
		listActiveServiceTags(db)
	]);

	const activeStep = parseStep(url.searchParams.get('step'), profile);
	const editing = url.searchParams.get('edit') === '1' && profile.publishState !== 'draft';
	if (editing && !['services', 'languages', 'area'].includes(activeStep)) {
		redirect(303, '/provider/profile/edit');
	}
	const serviceId = url.searchParams.get('service');
	const selectedService =
		editing && activeStep === 'services'
			? (profile.services.find((service) => service.id === serviceId) ?? null)
			: null;
	const missingSummary = profile.readiness.ready
		? ''
		: formatMissingFields(profile.readiness.missing);
	const proposedTagName = url.searchParams.get('proposedTag');
	const proposalFlash =
		url.searchParams.get('proposal') === 'ok' && proposedTagName
			? `“${proposedTagName}” submitted for review. You can keep building your profile.`
			: null;

	return {
		profile,
		activeStep,
		editing,
		selectedService,
		missingSummary,
		proposalFlash,
		areas: areas
			.filter((a) => a.isActive)
			.map((a) => ({ id: a.id, name: a.name }))
			.sort((a, b) => a.name.localeCompare(b.name)),
		languages,
		serviceTags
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
			return fail(400, { message: 'Could not save introduction.' });
		}
		redirect(303, '/provider/onboarding?step=services');
	},

	saveService: async ({ request, locals, url }) => {
		const db = getDb();
		const data = await request.formData();
		const name = String(data.get('name') ?? '');
		const duration = String(data.get('durationMinutes') ?? '');
		const price = String(data.get('priceRands') ?? '');
		const tagIds = data.getAll('tagIds').map(String);
		const requestedId = data.get('serviceId');
		let serviceId: ServiceId | undefined;
		try {
			for (const tagId of tagIds) asId<'ServiceTagId'>(tagId);
			if (typeof requestedId === 'string' && requestedId) {
				serviceId = asId<'ServiceId'>(requestedId);
			}
		} catch {
			return fail(422, { message: 'Select a valid service and service tags.' });
		}
		const result = await saveService(
			db,
			locals.auth.userId!,
			{
				name,
				durationMinutes: Number(duration),
				priceCents: price.trim() ? Math.round(Number(price) * 100) : NaN
			},
			crypto.randomUUID(),
			new Date(),
			{ ...(serviceId ? { serviceId } : {}), tagIds, requireTag: true }
		);
		if (!result.ok) {
			const failure = serviceSaveFailure(result.error);
			return fail(failure.status, {
				message: failure.message,
				serviceDraft: { name, duration, price, tagIds }
			});
		}
		if (url.searchParams.get('edit') === '1')
			redirect(303, '/provider/profile/edit?saved=services');
		redirect(303, '/provider/onboarding?step=languages');
	},

	linkServiceTag: async ({ request, locals }) => {
		const result = await linkMatchedServiceTag(
			getDb(),
			locals.auth.userId!,
			String((await request.formData()).get('tagId') ?? ''),
			crypto.randomUUID(),
			new Date()
		);
		if (!result.ok) return fail(422, { message: 'That tag does not match one of your services.' });
		return { message: 'Tag added. Seekers can now find you for this service.' };
	},

	saveLanguages: async ({ request, locals, url }) => {
		const db = getDb();
		const data = await request.formData();
		const codes = data.getAll('codes').map(String);
		const result = await setLanguages(
			db,
			locals.auth.userId!,
			codes,
			crypto.randomUUID(),
			new Date()
		);
		if (!result.ok) {
			if (result.error.kind === 'validation_failed') {
				return fail(422, { issues: result.error.issues, codes });
			}
			return fail(400, { message: 'Could not save languages.' });
		}
		if (url.searchParams.get('edit') === '1')
			redirect(303, '/provider/profile/edit?saved=languages');
		redirect(303, '/provider/onboarding?step=area');
	},

	saveArea: async ({ request, locals, url }) => {
		const db = getDb();
		const data = await request.formData();
		const areaId = String(data.get('areaId') ?? '');
		try {
			const result = await updateArea(
				db,
				locals.auth.userId!,
				asId<'AreaId'>(areaId),
				crypto.randomUUID(),
				new Date()
			);
			if (!result.ok) {
				return fail(400, { message: 'Could not save area.' });
			}
		} catch {
			return fail(422, { issues: [{ path: 'areaId', message: 'Select a valid area.' }] });
		}
		if (url.searchParams.get('edit') === '1') redirect(303, '/provider/profile/edit?saved=area');
		redirect(303, '/provider/onboarding?step=publish');
	},
	proposeTag: async ({ request, locals, url }) => {
		const db = getDb();
		const data = await request.formData();
		const name = String(data.get('name') ?? '');
		const result = await proposeServiceTag(db, locals.auth.userId!, name);
		if (!result.ok) {
			if (result.error.kind === 'validation_failed') {
				return fail(422, {
					issues: result.error.issues,
					proposalName: name,
					proposalMessage: 'Enter a tag name up to 60 characters.'
				});
			}
			return fail(400, { proposalMessage: 'Could not submit that tag proposal. Try again.' });
		}
		const trimmed = name.trim();
		redirect(
			303,
			`/provider/onboarding?step=services&proposal=ok&proposedTag=${encodeURIComponent(trimmed)}${url.searchParams.get('edit') === '1' ? '&edit=1' : ''}`
		);
	},

	publish: async ({ locals, request }) => {
		const form = await request.formData();
		const db = getDb();
		const result = await publishProfileForOwner(
			db,
			locals.auth.userId!,
			crypto.randomUUID(),
			new Date()
		);
		if (!result.ok) {
			if (result.error.kind === 'validation_failed') {
				return fail(422, { issues: result.error.issues });
			}
			return fail(400, { message: 'Could not publish your profile.' });
		}
		if (result.value.firstPublication) {
			log('info', 'journey metric', {
				event: 'first_publication',
				viewport: parseViewportBand(form.get('viewport'))
			});
		}
		redirect(303, '/provider/dashboard');
	}
};
