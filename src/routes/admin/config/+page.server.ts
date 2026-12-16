import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import type { Role } from '$lib/server/shared/auth-context';
import { SystemClock } from '$lib/server/shared/clock';
import {
	createLexiconEntry,
	listConfig,
	listLexicon,
	updateConfig,
	type ConfigKey
} from '$lib/server/modules/platform-configuration';
import {
	adminCreateServiceTag,
	adminRetireServiceTag,
	listServiceTagsForAdmin
} from '$lib/server/modules/provider-profile';
import { LEXICON_ENTRY_TYPES } from '$lib/server/modules/discovery-search';
import {
	CONFIG_FIELDS,
	CONFIG_SECTION_LABELS,
	defaultMapsToForLexiconType,
	parseConfigFormValue,
	RAND_CONFIG_KEYS
} from '$lib/admin/platform-config-fields';

/** Form field name for a setting in the single settings form. */
const fieldName = (key: ConfigKey) => `value:${key}`;

export const _requiredRole: Role = 'admin';

export const load: PageServerLoad = async () => {
	const db = getDb();
	const [config, lexicon, serviceTags] = await Promise.all([
		listConfig(),
		listLexicon(db),
		listServiceTagsForAdmin(db)
	]);
	return {
		config,
		lexicon,
		serviceTags,
		configFields: CONFIG_FIELDS,
		configSections: CONFIG_SECTION_LABELS,
		lexiconEntryTypes: LEXICON_ENTRY_TYPES
	};
};

export const actions: Actions = {
	/**
	 * Saves every changed setting from one form (A-05). Nothing is written while any field is
	 * invalid, and price changes need an explicit confirmation.
	 */
	saveConfig: async ({ request, locals }) => {
		const form = await request.formData();
		const current = new Map((await listConfig()).map((row) => [row.key, row.value]));
		const fieldErrors: Record<string, string> = {};
		const changes: Array<{ key: ConfigKey; value: unknown }> = [];
		for (const field of CONFIG_FIELDS) {
			const raw = form.get(fieldName(field.key));
			if (field.readOnly || raw === null) continue;
			const parsed = parseConfigFormValue(field.key, String(raw));
			if (!parsed.ok) {
				fieldErrors[field.key] = parsed.message;
				continue;
			}
			if (JSON.stringify(parsed.value) !== JSON.stringify(current.get(field.key))) {
				changes.push({ key: field.key, value: parsed.value });
			}
		}
		if (Object.keys(fieldErrors).length > 0) {
			return fail(422, { message: 'Fix the highlighted settings, then save again.', fieldErrors });
		}
		if (changes.length === 0) {
			return { saved: true, savedCount: 0 };
		}
		const pricingChanged = changes.some((change) => RAND_CONFIG_KEYS.has(change.key));
		if (pricingChanged && form.get('confirmPricing') !== 'on') {
			return fail(422, {
				message: 'Confirm the new prices before saving — providers are billed at these amounts.',
				needsPricingConfirmation: true
			});
		}

		const savedKeys: ConfigKey[] = [];
		for (const change of changes) {
			const result = await updateConfig(getDb(), {
				key: change.key,
				value: change.value,
				actor: locals.auth,
				clock: new SystemClock(),
				correlationId: locals.correlationId
			});
			if (!result.ok) {
				const message =
					result.error.kind === 'validation_failed'
						? (result.error.issues[0]?.message ?? 'That value could not be saved.')
						: 'That value could not be saved.';
				return fail(422, {
					message: savedKeys.length
						? `Saved ${savedKeys.length} setting(s); the rest were not saved.`
						: 'Nothing was saved.',
					fieldErrors: { [change.key]: message }
				});
			}
			savedKeys.push(change.key);
		}
		return { saved: true, savedCount: savedKeys.length };
	},
	createServiceTag: async ({ request }) => {
		const form = await request.formData();
		const name = String(form.get('name') ?? '');
		const result = await adminCreateServiceTag(getDb(), { name });
		if (!result.ok) {
			if (result.error.kind === 'validation_failed') {
				return fail(422, {
					message: result.error.issues[0]?.message ?? 'Could not add that tag.'
				});
			}
			if (result.error.kind === 'conflict') {
				return fail(409, { message: result.error.reason });
			}
			return fail(422, { message: 'Could not add that tag.' });
		}
		return { tagCreated: true, tagId: result.value.id };
	},
	retireServiceTag: async ({ request }) => {
		const form = await request.formData();
		const tagId = String(form.get('tagId') ?? '');
		const result = await adminRetireServiceTag(getDb(), { id: tagId });
		if (!result.ok) {
			return fail(422, { message: 'Could not retire that tag.' });
		}
		return { tagRetired: true, tagId };
	},
	createLexicon: async ({ request, locals }) => {
		const form = await request.formData();
		const term = String(form.get('term') ?? '').trim();
		const entryType = String(form.get('entryType') ?? '');
		const serviceTagId = String(form.get('serviceTagId') ?? '').trim();
		const languageCode = String(form.get('languageCode') ?? '').trim();
		const synonymOf = String(form.get('synonymOf') ?? '').trim();

		if (!term) {
			return fail(422, { message: 'Enter a lexicon term.' });
		}

		let mapsTo = defaultMapsToForLexiconType(entryType, serviceTagId || undefined);
		if (entryType === 'language') {
			mapsTo = { language: languageCode || 'en' };
		}
		if (entryType === 'synonym') {
			if (!synonymOf) {
				return fail(422, { message: 'Enter the canonical term this synonym maps to.' });
			}
			mapsTo = { of: synonymOf };
		}
		if (entryType === 'service_term' && !serviceTagId) {
			return fail(422, { message: 'Choose a service tag for this term.' });
		}

		const result = await createLexiconEntry(getDb(), {
			term,
			entryType,
			mapsTo,
			actor: locals.auth,
			correlationId: locals.correlationId
		});
		if (!result.ok) {
			if (result.error.kind === 'validation_failed') {
				return fail(422, {
					message: result.error.issues[0]?.message ?? 'Could not add that lexicon entry.'
				});
			}
			return fail(422, { message: 'Could not add that lexicon entry.' });
		}
		return { lexiconCreated: true, lexiconId: result.value.id };
	}
};
