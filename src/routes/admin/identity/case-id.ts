import { isAdminTargetId } from '$lib/admin/target-id';

/** A missing or malformed case id is a form error, not a server crash. */
export function identityCaseIdError(raw: string): string | null {
	const trimmed = raw.trim();
	if (!trimmed) return 'Missing case.';
	if (!isAdminTargetId(trimmed)) return "That isn't a valid case ID.";
	return null;
}

export function identityCaseId(raw: string): string | null {
	if (identityCaseIdError(raw)) return null;
	return raw.trim();
}
