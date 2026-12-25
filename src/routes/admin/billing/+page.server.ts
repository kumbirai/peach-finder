import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import {
	addManualStatementLine,
	applyStatementLine,
	currentLapsePause,
	dismissStatementLine,
	importStatement,
	listStatementLines,
	recordCreditPayout,
	recordInvoiceRefund,
	type ApplyTarget
} from '$lib/server/modules/listing-billing';
import { getConfig } from '$lib/server/modules/platform-configuration';
import type { Role } from '$lib/server/shared/auth-context';
import { useCaseErrorToHttp } from '$lib/server/shared/api';
import { asId, InvalidIdError, type UserId } from '$lib/server/shared/ids';
import { isAdminTargetId } from '$lib/admin/target-id';
import type { UseCaseError } from '$lib/server/shared/result';
import { parseRandsToCents } from '$lib/admin/platform-config-fields';

export const _requiredRole: Role = 'admin';

/** Admin bookkeeping for non-card payments (FR-ADM-10): never moderation, never a profile gate. */
export const load: PageServerLoad = async () => {
	const db = getDb();
	const [open, resolved, pause] = await Promise.all([
		listStatementLines(db, { states: ['suggested', 'unmatched'], limit: 200 }),
		listStatementLines(db, { states: ['applied', 'dismissed'], limit: 30 }),
		currentLapsePause(db)
	]);
	return {
		suggested: open.filter((line) => line.state === 'suggested'),
		exceptions: open.filter((line) => line.state === 'unmatched'),
		resolved,
		pause,
		manualEftEnabled: getConfig('listing-billing.enabled_rails').includes('manual_eft')
	};
};

function failFrom(error: UseCaseError, lineId?: string) {
	const { status, body } = useCaseErrorToHttp(error);
	const fieldErrors = Object.fromEntries(
		(body.error.fields ?? []).map((field) => [field.path, field.message])
	);
	return fail(status, {
		message: body.error.fields?.[0]?.message ?? body.error.message,
		fieldErrors,
		lineId: lineId ?? null
	});
}

function invalid(field: string, message: string, lineId?: string) {
	return fail(422, { message, fieldErrors: { [field]: message }, lineId: lineId ?? null });
}

function text(form: FormData, name: string): string {
	return String(form.get(name) ?? '').trim();
}

function adminFrom(locals: App.Locals): { id: UserId } {
	return { id: locals.auth.userId! };
}

function providerProfileIdFrom(raw: string) {
	try {
		return asId<'ProviderProfileId'>(raw);
	} catch (error) {
		if (error instanceof InvalidIdError) return null;
		throw error;
	}
}

export const actions: Actions = {
	importStatement: async ({ request, locals }) => {
		const form = await request.formData();
		const file = form.get('statementFile');
		const csv =
			file instanceof File && file.size > 0 ? await file.text() : text(form, 'statementText');
		if (!csv) return invalid('statement', 'Choose a CSV file or paste the statement.');
		const result = await importStatement(getDb(), {
			csv,
			admin: adminFrom(locals),
			now: new Date(),
			correlationId: locals.correlationId
		});
		if (!result.ok) return failFrom(result.error);
		return { imported: result.value };
	},

	addLine: async ({ request, locals }) => {
		const form = await request.formData();
		const postedOn = text(form, 'postedOn');
		const amountCents = parseRandsToCents(text(form, 'amount'));
		const description = text(form, 'description');
		if (!/^\d{4}-\d{2}-\d{2}$/.test(postedOn))
			return invalid('postedOn', 'Enter the payment date.');
		if (amountCents === null || amountCents <= 0) {
			return invalid('amount', 'Enter the amount in rands, such as 99 or 99.50.');
		}
		if (!description) return invalid('description', 'Enter the description from the bank.');
		const result = await addManualStatementLine(getDb(), {
			postedOn,
			amountCents,
			description,
			admin: adminFrom(locals),
			now: new Date(),
			correlationId: locals.correlationId
		});
		if (!result.ok) return failFrom(result.error);
		return { lineAdded: result.value.state };
	},

	apply: async ({ request, locals }) => {
		const form = await request.formData();
		const lineId = text(form, 'lineId');
		if (!isAdminTargetId(lineId))
			return invalid('lineId', 'That payment line is not valid.', lineId);
		const targetKind = text(form, 'target');
		let target: ApplyTarget;
		if (targetKind === 'reference') {
			const reference = text(form, 'reference');
			if (!reference) return invalid('reference', 'Enter the payment reference.', lineId);
			target = { kind: 'reference', reference };
		} else if (targetKind === 'credit') {
			const providerProfileId = providerProfileIdFrom(text(form, 'providerProfileId'));
			if (!providerProfileId) {
				return invalid('providerProfileId', 'Enter the provider profile id.', lineId);
			}
			target = { kind: 'credit', providerProfileId };
		} else {
			target = { kind: 'suggested' };
		}
		const result = await applyStatementLine(getDb(), {
			lineId,
			target,
			note: text(form, 'note'),
			admin: adminFrom(locals),
			now: new Date(),
			correlationId: locals.correlationId
		});
		if (!result.ok) return failFrom(result.error, lineId);
		return { appliedLineId: lineId, outcome: result.value.outcome.status };
	},

	dismiss: async ({ request, locals }) => {
		const form = await request.formData();
		const lineId = text(form, 'lineId');
		if (!isAdminTargetId(lineId))
			return invalid('lineId', 'That payment line is not valid.', lineId);
		const result = await dismissStatementLine(getDb(), {
			lineId,
			note: text(form, 'note'),
			admin: adminFrom(locals),
			now: new Date(),
			correlationId: locals.correlationId
		});
		if (!result.ok) return failFrom(result.error, lineId);
		return { dismissedLineId: lineId };
	},

	recordRefund: async ({ request, locals }) => {
		const form = await request.formData();
		const invoiceId = text(form, 'invoiceId');
		const amountCents = parseRandsToCents(text(form, 'amount'));
		const method = text(form, 'method');
		if (!isAdminTargetId(invoiceId)) return invalid('invoiceId', 'Enter a valid invoice ID.');
		if (amountCents === null) return invalid('amount', 'Enter the refund amount in rands.');
		if (method !== 'bank_transfer' && method !== 'credit') {
			return invalid('method', 'Choose how the refund was paid.');
		}
		const result = await recordInvoiceRefund(getDb(), {
			invoiceId,
			amountCents,
			method,
			reason: text(form, 'reason'),
			admin: adminFrom(locals),
			now: new Date(),
			correlationId: locals.correlationId
		});
		if (!result.ok) return failFrom(result.error);
		return { refunded: result.value };
	},

	payOutCredit: async ({ request, locals }) => {
		const form = await request.formData();
		const providerProfileId = providerProfileIdFrom(text(form, 'providerProfileId'));
		const amountCents = parseRandsToCents(text(form, 'amount'));
		if (!providerProfileId) return invalid('providerProfileId', 'Enter the provider profile id.');
		if (amountCents === null) return invalid('amount', 'Enter the amount in rands.');
		const result = await recordCreditPayout(getDb(), {
			providerProfileId,
			amountCents,
			reason: text(form, 'reason'),
			admin: adminFrom(locals),
			now: new Date(),
			correlationId: locals.correlationId
		});
		if (!result.ok) return failFrom(result.error);
		return { paidOut: result.value };
	}
};
