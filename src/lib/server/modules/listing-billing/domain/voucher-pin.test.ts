import { describe, expect, it } from 'vitest';
import { matchesPinLength, normalizeVoucherPin, voucherPinLast4 } from './voucher-pin';

describe('voucher PIN handling', () => {
	it('strips spaces and dashes', () => {
		expect(normalizeVoucherPin('1234 5678-9012 3456')).toBe('1234567890123456');
	});

	it('rejects anything that is not digits', () => {
		expect(normalizeVoucherPin('1234abcd')).toBeNull();
		expect(normalizeVoucherPin('')).toBeNull();
	});

	it('keeps only the last four digits for the audit trail', () => {
		expect(voucherPinLast4('1234567890123456')).toBe('3456');
	});

	it('checks the issuer PIN length', () => {
		expect(matchesPinLength('123456789012', [12])).toBe(true);
		expect(matchesPinLength('1234567890123', [12, 16])).toBe(false);
	});
});
