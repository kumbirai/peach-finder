/**
 * Voucher PINs are bearer value (SR-INT-08): they are normalised for the issuer call and reduced to
 * their last four digits for the audit trail. Nothing here keeps or logs the full PIN.
 */
export function normalizeVoucherPin(raw: string): string | null {
	const digits = raw.replace(/[\s-]/g, '');
	return /^\d+$/.test(digits) ? digits : null;
}

export function voucherPinLast4(pin: string): string {
	return pin.slice(-4);
}

export function matchesPinLength(pin: string, allowedLengths: readonly number[]): boolean {
	return allowedLengths.includes(pin.length);
}
