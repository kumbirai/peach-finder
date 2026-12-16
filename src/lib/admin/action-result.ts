/** Reads a success action payload without assuming the shape of `result.data`. */
export function actionResultMessage(data: unknown): string | undefined {
	if (!data || typeof data !== 'object' || !('message' in data)) return undefined;
	const message = data.message;
	return typeof message === 'string' ? message : undefined;
}

/** A plain message from a form action, including failures that only return `message`. */
export function formMessage(form: unknown): string {
	if (!form || typeof form !== 'object' || !('message' in form)) return '';
	return typeof form.message === 'string' ? form.message : '';
}

/**
 * Page-level alert text. Empty when `message` is already shown on one of
 * `placedFields`, so the same sentence is not announced twice.
 */
export function bannerFormMessage(form: unknown, placedFields: readonly string[]): string {
	const message = formMessage(form);
	if (!message) return '';
	const errors = fieldErrorMap(form);
	if (placedFields.some((name) => errors[name] === message)) return '';
	return message;
}

/** Server field errors as a string map. Empty when this action result has none. */
export function fieldErrorMap(form: unknown): Record<string, string> {
	if (!form || typeof form !== 'object' || !('fieldErrors' in form)) return {};
	const errors = form.fieldErrors;
	if (!errors || typeof errors !== 'object') return {};
	const out: Record<string, string> = {};
	for (const [key, value] of Object.entries(errors)) {
		if (typeof value === 'string' && value) out[key] = value;
	}
	return out;
}

/**
 * One field error. When `match` is set, the error is shown only on the row
 * whose action result carries the same id.
 */
export function fieldError(
	form: unknown,
	name: string,
	match?: { key: string; value: string }
): string {
	if (match) {
		if (!form || typeof form !== 'object' || !(match.key in form)) return '';
		if ((form as Record<string, unknown>)[match.key] !== match.value) return '';
	}
	return fieldErrorMap(form)[name] ?? '';
}
