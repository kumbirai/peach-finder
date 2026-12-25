import { formatRand } from '../../../../format-rand';
import type { ExtractedEftReference } from './eft-reference';

export type MatchCandidateInvoice = {
	status: string;
	amountCents: number;
	amountPaidCents: number;
};

export type StatementLineMatch =
	{ state: 'suggested'; note: string } | { state: 'unmatched'; note: string };

/**
 * Only an exact match — a valid reference on an open invoice for exactly the amount still due —
 * is suggested. Everything else goes to the exceptions list for an admin decision (FR-ADM-10).
 */
export function classifyStatementLine(input: {
	amountCents: number;
	extracted: ExtractedEftReference;
	invoice: MatchCandidateInvoice | null;
}): StatementLineMatch {
	const { extracted } = input;
	if (extracted.kind === 'none') {
		return { state: 'unmatched', note: 'No Peach Finder payment reference in the description.' };
	}
	if (extracted.kind === 'invalid_check') {
		return {
			state: 'unmatched',
			note: `Possible mistyped reference ${extracted.candidate} — its check character does not match.`
		};
	}
	if (extracted.kind === 'ambiguous') {
		return {
			state: 'unmatched',
			note: `More than one reference in the description: ${extracted.references.join(', ')}.`
		};
	}
	if (!input.invoice) {
		return { state: 'unmatched', note: `Reference ${extracted.reference} is not on any invoice.` };
	}
	if (input.invoice.status === 'void') {
		return {
			state: 'unmatched',
			note: `Reference ${extracted.reference} expired before this payment arrived. Applying it adds the money as account credit.`
		};
	}
	if (input.invoice.status !== 'pending') {
		return {
			state: 'unmatched',
			note: `Invoice for ${extracted.reference} is already ${input.invoice.status}. Applying it adds the money as account credit.`
		};
	}
	const dueCents = input.invoice.amountCents - input.invoice.amountPaidCents;
	if (input.amountCents !== dueCents) {
		const direction = input.amountCents > dueCents ? 'more' : 'less';
		return {
			state: 'unmatched',
			note: `Paid ${formatRand(input.amountCents)}, ${direction} than the ${formatRand(dueCents)} due on ${extracted.reference}.`
		};
	}
	return { state: 'suggested', note: `Matches ${extracted.reference} exactly.` };
}
