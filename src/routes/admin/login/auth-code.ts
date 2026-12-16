/** First non-empty authenticator or backup code. An empty input is submitted as "", which `??` would keep. */
export function firstAdminAuthCode(
	totpCode: FormDataEntryValue | null,
	backupCode: FormDataEntryValue | null
): string {
	return [totpCode, backupCode].map((value) => String(value ?? '').trim()).find(Boolean) ?? '';
}
