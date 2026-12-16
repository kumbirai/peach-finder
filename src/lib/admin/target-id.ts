/** Same shape as the shared-kernel UUIDv7 check, kept here so admin pages can validate without a server import. */
const UUID_V7_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const ADMIN_TARGET_ID_MESSAGE =
	"That isn't a valid ID. Paste the full ID from Accounts or the report.";

export function isAdminTargetId(raw: string): boolean {
	return UUID_V7_RE.test(raw.trim());
}

/** Route param that is safe to pass to `asId`. A bad value is null, not a thrown 500. */
export function adminRecordId(raw: string | undefined): string | null {
	const parsed = parseAdminTargetId(raw ?? '');
	return parsed.ok ? parsed.id : null;
}

export function parseAdminTargetId(
	raw: string
): { ok: true; id: string } | { ok: false; message: string } {
	const trimmed = raw.trim();
	if (!trimmed) {
		return { ok: false, message: 'Enter the target identifier.' };
	}
	if (!UUID_V7_RE.test(trimmed)) {
		return { ok: false, message: ADMIN_TARGET_ID_MESSAGE };
	}
	return { ok: true, id: trimmed };
}
