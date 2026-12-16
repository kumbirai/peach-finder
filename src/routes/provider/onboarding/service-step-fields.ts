export type ServiceStepFields = {
	name: string;
	durationMinutes: number | undefined;
	priceRands: number | undefined;
	tagIds: string[];
};

/**
 * A tag proposal reloads the services step without a saved service. That reload must not
 * discard the service the provider is still filling in, whether new or being edited (the
 * Continue control stays disabled until a search tag is selected). A real save or draft
 * replaces the fields. A service name that matches a catalog tag is selected only when the
 * server did not send the provider's own tag choice, so a deselected tag stays deselected.
 */
export function nextServiceStepFields(input: {
	proposalOnly: boolean;
	current: ServiceStepFields;
	loaded: ServiceStepFields;
	tagChoiceSent: boolean;
	matchedTagId: string | null;
}): ServiceStepFields {
	if (input.proposalOnly && input.current.name.trim()) return input.current;
	const tagIds = [...input.loaded.tagIds];
	if (!input.tagChoiceSent && input.matchedTagId && !tagIds.includes(input.matchedTagId)) {
		tagIds.push(input.matchedTagId);
	}
	return { ...input.loaded, tagIds };
}

/** A blank draft number stays blank; `Number('')` would show 0. */
export function draftNumber(raw: string | number | null | undefined): number | undefined {
	if (raw == null) return undefined;
	const text = String(raw).trim();
	if (!text) return undefined;
	const value = Number(text);
	return Number.isFinite(value) ? value : undefined;
}
