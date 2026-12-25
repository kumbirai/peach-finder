/**
 * Manual-EFT payment references (billing LLD §13.4): `PF` + 7 random characters + 1 check
 * character, all from Crockford's base32 alphabet, e.g. `PF7K3QZ9M4`. Ten characters fit any
 * banking app's beneficiary-reference field; the Luhn mod-32 check catches every single-character
 * typo and every adjacent transposition, so a mistyped reference never matches someone else's.
 */
export const EFT_REFERENCE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const EFT_REFERENCE_PREFIX = 'PF';
export const EFT_REFERENCE_BODY_LENGTH = 7;
export const EFT_REFERENCE_LENGTH = EFT_REFERENCE_PREFIX.length + EFT_REFERENCE_BODY_LENGTH + 1;

const BASE = EFT_REFERENCE_ALPHABET.length;

/** Crockford decoding aliases: people type O for 0 and I/L for 1. */
const ALIASES: Record<string, string> = { O: '0', I: '1', L: '1' };

function codePoint(char: string): number {
	return EFT_REFERENCE_ALPHABET.indexOf(char);
}

function luhnCheckCharacter(body: string): string {
	let factor = 2;
	let sum = 0;
	for (let i = body.length - 1; i >= 0; i--) {
		let addend = factor * codePoint(body[i]!);
		factor = factor === 2 ? 1 : 2;
		addend = Math.floor(addend / BASE) + (addend % BASE);
		sum += addend;
	}
	return EFT_REFERENCE_ALPHABET[(BASE - (sum % BASE)) % BASE]!;
}

function hasValidCheckCharacter(bodyWithCheck: string): boolean {
	let factor = 1;
	let sum = 0;
	for (let i = bodyWithCheck.length - 1; i >= 0; i--) {
		let addend = factor * codePoint(bodyWithCheck[i]!);
		factor = factor === 2 ? 1 : 2;
		addend = Math.floor(addend / BASE) + (addend % BASE);
		sum += addend;
	}
	return sum % BASE === 0;
}

/** Builds a reference from random bytes (one byte per body character; only the low 5 bits count). */
export function eftReferenceFromRandomBytes(bytes: Uint8Array): string {
	if (bytes.length < EFT_REFERENCE_BODY_LENGTH) {
		throw new Error(`Need ${EFT_REFERENCE_BODY_LENGTH} random bytes for an EFT reference`);
	}
	let body = '';
	for (let i = 0; i < EFT_REFERENCE_BODY_LENGTH; i++) {
		body += EFT_REFERENCE_ALPHABET[bytes[i]! % BASE];
	}
	return `${EFT_REFERENCE_PREFIX}${body}${luhnCheckCharacter(body)}`;
}

/** Upper-cases, removes separators and maps Crockford aliases. Returns null for foreign characters. */
export function normalizeEftReference(raw: string): string | null {
	let normalized = '';
	for (const char of raw.toUpperCase().replace(/[\s\-_.]/g, '')) {
		const mapped = ALIASES[char] ?? char;
		if (codePoint(mapped) < 0) return null;
		normalized += mapped;
	}
	return normalized;
}

export function isValidEftReference(raw: string): boolean {
	const normalized = normalizeEftReference(raw);
	if (!normalized || normalized.length !== EFT_REFERENCE_LENGTH) return false;
	if (!normalized.startsWith(EFT_REFERENCE_PREFIX)) return false;
	return hasValidCheckCharacter(normalized.slice(EFT_REFERENCE_PREFIX.length));
}

export type ExtractedEftReference =
	| { kind: 'found'; reference: string }
	| { kind: 'none' }
	| { kind: 'invalid_check'; candidate: string }
	| { kind: 'ambiguous'; references: string[] };

/**
 * Finds the payment reference in a bank-statement narrative. Separators are removed first because
 * payers often split the reference ("PF7K3 QZ9M4"). Only candidates with a valid check character
 * count; a lone candidate with a bad check character is reported so the admin sees the likely typo.
 */
export function extractEftReference(narrative: string): ExtractedEftReference {
	const compact = narrative.toUpperCase().replace(/[^0-9A-Z]/g, '');
	const valid = new Set<string>();
	let invalidCandidate: string | null = null;
	for (let start = compact.indexOf('PF'); start >= 0; start = compact.indexOf('PF', start + 1)) {
		const candidate = compact.slice(start, start + EFT_REFERENCE_LENGTH);
		if (candidate.length < EFT_REFERENCE_LENGTH) break;
		const normalized = normalizeEftReference(candidate);
		if (normalized && isValidEftReference(normalized)) {
			valid.add(normalized);
		} else if (normalized && invalidCandidate === null) {
			invalidCandidate = normalized;
		}
	}
	if (valid.size === 1) return { kind: 'found', reference: [...valid][0]! };
	if (valid.size > 1) return { kind: 'ambiguous', references: [...valid].sort() };
	if (invalidCandidate) return { kind: 'invalid_check', candidate: invalidCandidate };
	return { kind: 'none' };
}
