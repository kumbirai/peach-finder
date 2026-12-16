/**
 * Settings drafts after the page data reloads. A key whose stored value changed (e.g. it was
 * just saved) takes the new stored value; every other key keeps what the admin typed, so a
 * service-tag or lexicon action on the same page does not discard unsaved settings.
 */
export function mergeConfigDrafts(
	previousStored: Record<string, string>,
	stored: Record<string, string>,
	drafts: Record<string, string>
): Record<string, string> {
	const next: Record<string, string> = {};
	for (const [key, value] of Object.entries(stored)) {
		const draft = drafts[key];
		next[key] = draft === undefined || previousStored[key] !== value ? value : draft;
	}
	return next;
}
