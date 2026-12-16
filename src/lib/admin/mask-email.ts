/** Shows the account on the second sign-in step without repeating the full address. */
export function maskEmail(email: string): string {
	const trimmed = email.trim();
	const at = trimmed.indexOf('@');
	if (at <= 0 || at === trimmed.length - 1) return 'your account';
	const local = trimmed.slice(0, at);
	const domain = trimmed.slice(at + 1);
	const visible = local.slice(0, 1);
	return `${visible}•••@${domain}`;
}
