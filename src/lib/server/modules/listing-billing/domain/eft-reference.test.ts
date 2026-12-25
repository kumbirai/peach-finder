import { describe, expect, it } from 'vitest';
import {
	EFT_REFERENCE_ALPHABET,
	EFT_REFERENCE_LENGTH,
	eftReferenceFromRandomBytes,
	extractEftReference,
	isValidEftReference,
	normalizeEftReference
} from './eft-reference';

const BYTES = Uint8Array.from([7, 19, 3, 23, 31, 9, 20]);

describe('EFT payment reference', () => {
	it('builds a 10-character PF reference with a valid check character', () => {
		const reference = eftReferenceFromRandomBytes(BYTES);
		expect(reference).toHaveLength(EFT_REFERENCE_LENGTH);
		expect(reference.startsWith('PF')).toBe(true);
		expect(isValidEftReference(reference)).toBe(true);
	});

	it('rejects too few random bytes', () => {
		expect(() => eftReferenceFromRandomBytes(Uint8Array.from([1, 2, 3]))).toThrow();
	});

	it('detects every single-character substitution', () => {
		const reference = eftReferenceFromRandomBytes(BYTES);
		for (let position = 2; position < reference.length; position++) {
			for (const replacement of EFT_REFERENCE_ALPHABET) {
				if (replacement === reference[position]) continue;
				const typo = reference.slice(0, position) + replacement + reference.slice(position + 1);
				expect(isValidEftReference(typo), typo).toBe(false);
			}
		}
	});

	it('detects every adjacent transposition of distinct characters', () => {
		const reference = eftReferenceFromRandomBytes(BYTES);
		for (let position = 2; position < reference.length - 1; position++) {
			const a = reference[position]!;
			const b = reference[position + 1]!;
			if (a === b) continue;
			const swapped = reference.slice(0, position) + b + a + reference.slice(position + 2);
			expect(isValidEftReference(swapped), swapped).toBe(false);
		}
	});

	it('normalizes case, separators and Crockford aliases', () => {
		const reference = eftReferenceFromRandomBytes(Uint8Array.from([0, 1, 0, 1, 0, 1, 0]));
		const typed = reference.toLowerCase().replace(/0/g, 'o').replace(/1/g, 'l');
		expect(normalizeEftReference(`${typed.slice(0, 5)} ${typed.slice(5)}`)).toBe(reference);
		expect(isValidEftReference(typed)).toBe(true);
	});

	it('rejects characters outside the alphabet', () => {
		expect(normalizeEftReference('PFUUUUUUUU')).toBeNull();
		expect(isValidEftReference('PF!234567')).toBe(false);
	});
});

describe('extractEftReference', () => {
	const reference = eftReferenceFromRandomBytes(BYTES);
	const other = eftReferenceFromRandomBytes(Uint8Array.from([1, 2, 3, 4, 5, 6, 8]));

	it('finds a reference inside a narrative, even when split by spaces', () => {
		expect(
			extractEftReference(`ACB CREDIT ${reference.slice(0, 4)} ${reference.slice(4)} JOE`)
		).toEqual({
			kind: 'found',
			reference
		});
	});

	it('reports no reference when there is none', () => {
		expect(extractEftReference('MAGTAPE CREDIT SALARY')).toEqual({ kind: 'none' });
	});

	it('reports a likely typo when the only candidate fails the check', () => {
		const typo = `${reference.slice(0, 9)}${reference[9] === '0' ? '1' : '0'}`;
		expect(extractEftReference(`PAYMENT ${typo}`)).toEqual({
			kind: 'invalid_check',
			candidate: typo
		});
	});

	it('reports ambiguity when two different valid references appear', () => {
		expect(extractEftReference(`${reference} ${other}`)).toEqual({
			kind: 'ambiguous',
			references: [reference, other].sort()
		});
	});

	it('treats the same reference repeated as one match', () => {
		expect(extractEftReference(`${reference} / ${reference}`)).toEqual({
			kind: 'found',
			reference
		});
	});
});
