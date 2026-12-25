import { describe, expect, it } from 'vitest';
import { classifyStatementLine } from './statement-matching';

const reference = 'PF7K3QZ9M4';
const openInvoice = { status: 'pending', amountCents: 9900, amountPaidCents: 0 };

describe('classifyStatementLine', () => {
	it('suggests an exact match on an open invoice', () => {
		expect(
			classifyStatementLine({
				amountCents: 9900,
				extracted: { kind: 'found', reference },
				invoice: openInvoice
			})
		).toEqual({ state: 'suggested', note: `Matches ${reference} exactly.` });
	});

	it('matches the remaining balance of a part-paid invoice', () => {
		expect(
			classifyStatementLine({
				amountCents: 5000,
				extracted: { kind: 'found', reference },
				invoice: { ...openInvoice, amountPaidCents: 4900 }
			}).state
		).toBe('suggested');
	});

	it.each([
		[{ kind: 'none' as const }, openInvoice, /No Peach Finder payment reference/],
		[
			{ kind: 'invalid_check' as const, candidate: 'PF7K3QZ9M5' },
			null,
			/mistyped reference PF7K3QZ9M5/
		],
		[{ kind: 'ambiguous' as const, references: ['PFA', 'PFB'] }, null, /More than one reference/],
		[{ kind: 'found' as const, reference }, null, /not on any invoice/],
		[{ kind: 'found' as const, reference }, { ...openInvoice, status: 'void' }, /expired/],
		[{ kind: 'found' as const, reference }, { ...openInvoice, status: 'paid' }, /already paid/]
	])('leaves %j for an admin', (extracted, invoice, note) => {
		const match = classifyStatementLine({ amountCents: 9900, extracted, invoice });
		expect(match.state).toBe('unmatched');
		expect(match.note).toMatch(note);
	});

	it('explains over- and underpayments', () => {
		expect(
			classifyStatementLine({
				amountCents: 15000,
				extracted: { kind: 'found', reference },
				invoice: openInvoice
			}).note
		).toMatch(/more than the R99 due/);
		expect(
			classifyStatementLine({
				amountCents: 5000,
				extracted: { kind: 'found', reference },
				invoice: openInvoice
			}).note
		).toMatch(/less than the R99 due/);
	});
});
